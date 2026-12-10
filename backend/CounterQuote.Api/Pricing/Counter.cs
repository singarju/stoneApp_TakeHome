using System.Text.Json.Serialization;

namespace CounterQuote.Api.Pricing;

// A counter is one closed polygon. Edge i runs from Points[i] to Points[i + 1].
// Corner i sits at Points[i]. All lengths are in inches.
public record Counter(
    List<Point> Points,
    List<EdgeType> Edges,
    List<Corner> Corners,
    List<Cutout> Cutouts,
    Material Material,
    Tier Tier = Tier.Mid);

public record Point(double X, double Y);

public record Corner(CornerType Type = CornerType.Square, double RadiusIn = 0);

// X and Y place the cutout center in inches. The price ignores them. The drawing and saved jobs use them.
public record Cutout(CutoutType Type, double X = 0, double Y = 0);

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum Material { Granite, Quartz, Marble, Quartzite, Laminate }

// Tier applies to granite and quartz only. Other materials ignore it.
[JsonConverter(typeof(JsonStringEnumConverter))]
public enum Tier { Entry, Mid, Premium }

// Wall edges sit against a wall and cost nothing.
[JsonConverter(typeof(JsonStringEnumConverter))]
public enum EdgeType { Wall, Eased, HalfBullnose, FullBullnose, Ogee, DoubleOgee, Mitered }

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum CornerType { Square, Radius, Clip }

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum CutoutType { SinkUndermount, SinkDropIn, SinkFarmhouse, Cooktop, FaucetHole }
