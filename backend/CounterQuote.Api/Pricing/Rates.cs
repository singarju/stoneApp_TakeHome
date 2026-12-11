namespace CounterQuote.Api.Pricing;

// Midpoints of 2026 US ranges. Sources and ranges are in research-notes.txt.
// S1 = Stonify cost overview, S2 = Stonify add-ons guide.
public static class Rates
{
    // Installed price per sq ft. Includes stone, eased edge, seams, install,
    // one sink cutout and one faucet hole. (S1)
    public static decimal Installed(Material material, Tier tier) => (material, tier) switch
    {
        (Material.Granite, Tier.Entry) => 50,
        (Material.Granite, Tier.Mid) => 80,
        (Material.Granite, Tier.Premium) => 110,
        (Material.Quartz, Tier.Entry) => 60,
        (Material.Quartz, Tier.Mid) => 85,
        (Material.Quartz, Tier.Premium) => 125,
        (Material.Marble, _) => 130,
        (Material.Quartzite, _) => 130,
        (Material.Laminate, _) => 35,
        _ => throw new InvalidCounterException($"No rate for {material}."),
    };

    // Upcharge per linear foot of exposed edge. (S2)
    public static decimal Edge(EdgeType edge) => edge switch
    {
        EdgeType.Wall => 0,
        EdgeType.Eased => 0,
        EdgeType.HalfBullnose => 6,
        EdgeType.FullBullnose => 12,
        EdgeType.Ogee => 20,
        EdgeType.DoubleOgee => 32,
        EdgeType.Mitered => 42,
        _ => throw new InvalidCounterException($"No rate for {edge}."),
    };

    // Each sink cutout. A farmhouse sink is an undermount cutout plus an upcharge. (S2)
    public static decimal SinkCutout(CutoutType type) => type == CutoutType.SinkDropIn ? 100 : 200;
    public const decimal FarmhouseUpcharge = 400;
    public const decimal Cooktop = 175;
    public const decimal FaucetHole = 50;

    // Each corner. Radius up to 3 in is the small rate. Larger is the big rate. (S2)
    public const double SmallRadiusMaxIn = 3;
    public const double MinRadiusIn = 1.5;
    public const double MaxRadiusIn = 6;
    public const decimal RadiusSmall = 100;
    public const decimal RadiusLarge = 175;
    public const decimal Clip = 100;

    public const decimal MinimumJob = 750;

    // Standard quartz slab length. A run longer than this needs an extra seam. (S3)
    public const double SlabLengthIn = 120;
}
