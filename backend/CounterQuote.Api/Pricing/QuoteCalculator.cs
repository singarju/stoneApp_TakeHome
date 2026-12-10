namespace CounterQuote.Api.Pricing;

public static class QuoteCalculator
{
    private const double Epsilon = 1e-9;

    public static Quote Calculate(Counter counter)
    {
        Validate(counter);

        List<Point> points = counter.Points;
        int n = points.Count;
        double signedArea = SignedArea(points);

        // Shops round the area up to whole square feet. (research-notes.txt, section 2)
        int sqFt = (int)Math.Ceiling(Math.Round(Math.Abs(signedArea) / 144, 6));

        var lines = new List<QuoteLine>();
        decimal installedRate = Rates.Installed(counter.Material, counter.Tier);
        lines.Add(new QuoteLine(MaterialLabel(counter), sqFt, "sq ft", installedRate, installedRate * sqFt));

        AddEdgeLines(counter, lines);
        AddCutoutLines(counter, lines);
        int reflexCorners = AddCornerLines(counter, signedArea, lines);

        decimal subtotal = lines.Sum(l => l.Amount);
        if (subtotal < Rates.MinimumJob)
        {
            decimal shortfall = Rates.MinimumJob - subtotal;
            lines.Add(new QuoteLine("Minimum job charge adjustment", 1, "job", shortfall, shortfall));
            subtotal = Rates.MinimumJob;
        }

        int extraSeams = EstimateLongRunSeams(points);
        var warnings = new List<string>();
        if (extraSeams > 0)
            warnings.Add($"A run is longer than a {Rates.SlabLengthIn:0} in slab. Expect {extraSeams} extra seam(s).");

        // Seams are in the installed rate, so they carry no line. They show as a count.
        return new Quote(sqFt, lines, subtotal, reflexCorners + extraSeams, warnings);
    }

    private static void Validate(Counter counter)
    {
        List<Point>? points = counter.Points;
        if (points is null || points.Count < 3)
            throw new InvalidCounterException("A counter needs at least 3 points.");
        int n = points.Count;
        if (counter.Edges?.Count != n)
            throw new InvalidCounterException("The counter needs one edge per side.");
        if (counter.Corners?.Count != n)
            throw new InvalidCounterException("The counter needs one corner per point.");
        if (counter.Cutouts is null)
            throw new InvalidCounterException("The counter needs a cutouts list, empty if none.");
        if (points.Any(p => !double.IsFinite(p.X) || !double.IsFinite(p.Y)))
            throw new InvalidCounterException("Point coordinates must be numbers.");
        if (Math.Abs(SignedArea(points)) < Epsilon)
            throw new InvalidCounterException("The counter has no area.");

        for (int i = 0; i < n; i++)
        for (int j = i + 1; j < n; j++)
        {
            bool adjacent = j == i + 1 || (i == 0 && j == n - 1);
            if (adjacent) continue;
            if (SegmentsIntersect(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n]))
                throw new InvalidCounterException("The counter outline crosses itself.");
        }
    }

    private static void AddEdgeLines(Counter counter, List<QuoteLine> lines)
    {
        int n = counter.Points.Count;
        var inchesByType = new SortedDictionary<EdgeType, double>();
        for (int i = 0; i < n; i++)
        {
            EdgeType type = counter.Edges[i];
            if (Rates.Edge(type) == 0) continue;
            inchesByType[type] = inchesByType.GetValueOrDefault(type) + Length(counter.Points[i], counter.Points[(i + 1) % n]);
        }

        foreach ((EdgeType type, double inches) in inchesByType)
        {
            decimal feet = (decimal)(inches / 12);
            decimal rate = Rates.Edge(type);
            lines.Add(new QuoteLine($"{Words(type)} edge", Math.Round(feet, 2), "lin ft", rate, Math.Round(feet * rate, 2)));
        }
    }

    private static void AddCutoutLines(Counter counter, List<QuoteLine> lines)
    {
        List<CutoutType> sinks = counter.Cutouts.Select(c => c.Type)
            .Where(t => t is CutoutType.SinkUndermount or CutoutType.SinkDropIn or CutoutType.SinkFarmhouse)
            .ToList();

        // The first sink cutout is in the installed rate. A farmhouse upcharge still applies to it.
        foreach (CutoutType type in sinks.Distinct())
        {
            int paid = sinks.Count(s => s == type) - (sinks[0] == type ? 1 : 0);
            AddLine(lines, $"{Words(type)} cutout", paid, "each", Rates.SinkCutout(type));
        }
        AddLine(lines, "Farmhouse sink upcharge", sinks.Count(s => s == CutoutType.SinkFarmhouse), "each", Rates.FarmhouseUpcharge);

        int faucetHoles = counter.Cutouts.Count(c => c.Type == CutoutType.FaucetHole);
        AddLine(lines, "Extra faucet hole", Math.Max(0, faucetHoles - 1), "each", Rates.FaucetHole);

        int cooktops = counter.Cutouts.Count(c => c.Type == CutoutType.Cooktop);
        AddLine(lines, "Cooktop cutout", cooktops, "each", Rates.Cooktop);
    }

    // Returns the number of inside corners, which the seam estimate uses.
    private static int AddCornerLines(Counter counter, double signedArea, List<QuoteLine> lines)
    {
        List<Point> points = counter.Points;
        int n = points.Count;
        int smallRadius = 0, largeRadius = 0, clips = 0, reflex = 0;

        for (int i = 0; i < n; i++)
        {
            Point prev = points[(i + n - 1) % n], here = points[i], next = points[(i + 1) % n];
            double cross = (here.X - prev.X) * (next.Y - here.Y) - (here.Y - prev.Y) * (next.X - here.X);
            bool isReflex = cross * signedArea < -Epsilon;
            bool isConvex = cross * signedArea > Epsilon;
            if (isReflex) reflex++;

            Corner corner = counter.Corners[i];
            switch (corner.Type)
            {
                case CornerType.Radius:
                    if (!isConvex)
                        throw new InvalidCounterException($"Corner {i + 1}: a radius goes on an outside corner only.");
                    if (corner.RadiusIn < Rates.MinRadiusIn || corner.RadiusIn > Rates.MaxRadiusIn)
                        throw new InvalidCounterException($"Corner {i + 1}: radius must be {Rates.MinRadiusIn} to {Rates.MaxRadiusIn} in.");
                    if (corner.RadiusIn <= Rates.SmallRadiusMaxIn) smallRadius++; else largeRadius++;
                    break;
                case CornerType.Clip:
                    if (!isReflex)
                        throw new InvalidCounterException($"Corner {i + 1}: a clip goes on an inside corner only.");
                    clips++;
                    break;
            }
        }

        AddLine(lines, "Radius corner, up to 3 in", smallRadius, "each", Rates.RadiusSmall);
        AddLine(lines, "Radius corner, over 3 in", largeRadius, "each", Rates.RadiusLarge);
        AddLine(lines, "Clipped inside corner", clips, "each", Rates.Clip);
        return reflex;
    }

    // Each long run has a front and a back edge, so the long edges are halved.
    private static int EstimateLongRunSeams(List<Point> points)
    {
        int n = points.Count;
        int extraPerEdge = 0;
        for (int i = 0; i < n; i++)
        {
            double length = Length(points[i], points[(i + 1) % n]);
            extraPerEdge += Math.Max(0, (int)Math.Ceiling(length / Rates.SlabLengthIn) - 1);
        }
        return (extraPerEdge + 1) / 2;
    }

    private static void AddLine(List<QuoteLine> lines, string label, int quantity, string unit, decimal rate)
    {
        if (quantity > 0) lines.Add(new QuoteLine(label, quantity, unit, rate, rate * quantity));
    }

    private static string MaterialLabel(Counter counter) =>
        counter.Material is Material.Granite or Material.Quartz
            ? $"{counter.Material}, {counter.Tier.ToString().ToLowerInvariant()}"
            : counter.Material.ToString();

    // Turns "SinkUndermount" into "Sink undermount".
    private static string Words(Enum value) =>
        System.Text.RegularExpressions.Regex.Replace(value.ToString(), "(?<!^)([A-Z])", m => " " + m.Value.ToLowerInvariant());

    private static double Length(Point a, Point b) => Math.Sqrt((b.X - a.X) * (b.X - a.X) + (b.Y - a.Y) * (b.Y - a.Y));

    private static double SignedArea(List<Point> points)
    {
        double sum = 0;
        for (int i = 0; i < points.Count; i++)
        {
            Point a = points[i], b = points[(i + 1) % points.Count];
            sum += a.X * b.Y - b.X * a.Y;
        }
        return sum / 2;
    }

    private static bool SegmentsIntersect(Point a, Point b, Point c, Point d)
    {
        double d1 = Orient(c, d, a), d2 = Orient(c, d, b), d3 = Orient(a, b, c), d4 = Orient(a, b, d);
        if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0)))
            return true;
        return (d1 == 0 && InBox(c, d, a)) || (d2 == 0 && InBox(c, d, b))
            || (d3 == 0 && InBox(a, b, c)) || (d4 == 0 && InBox(a, b, d));
    }

    private static double Orient(Point p, Point q, Point r) => (q.X - p.X) * (r.Y - p.Y) - (q.Y - p.Y) * (r.X - p.X);

    private static bool InBox(Point p, Point q, Point r) =>
        r.X >= Math.Min(p.X, q.X) && r.X <= Math.Max(p.X, q.X) &&
        r.Y >= Math.Min(p.Y, q.Y) && r.Y <= Math.Max(p.Y, q.Y);
}
