using CounterQuote.Api.Controllers;
using CounterQuote.Api.Pricing;
using Microsoft.AspNetCore.Mvc;

namespace CounterQuote.Api.Tests;

public class QuoteCalculatorTests
{
    private static List<Corner> Square(int n) => Enumerable.Repeat(new Corner(), n).ToList();

    // 96 x 24 in = 16 sq ft. Back edge on the wall, the other three sides exposed.
    private static Counter Rectangle(
        double width = 96, double depth = 24, Material material = Material.Quartz, Tier tier = Tier.Mid,
        EdgeType[]? edges = null, List<Corner>? corners = null, CutoutType[]? cutouts = null) =>
        new(
            [new(0, 0), new(width, 0), new(width, depth), new(0, depth)],
            (edges ?? new[] { EdgeType.Wall, EdgeType.Eased, EdgeType.Eased, EdgeType.Eased }).ToList(),
            corners ?? Square(4),
            (cutouts ?? []).Select(t => new Cutout(t)).ToList(),
            material, tier);

    // Legs 120 and 96 in long, 24 in deep. 4608 sq in = 32 sq ft. One inside corner at (24, 24).
    private static Counter LShape(List<Corner>? corners = null) =>
        new(
            [new(0, 0), new(120, 0), new(120, 24), new(24, 24), new(24, 96), new(0, 96)],
            [EdgeType.Wall, EdgeType.Eased, EdgeType.Eased, EdgeType.Eased, EdgeType.Eased, EdgeType.Wall],
            corners ?? Square(6), [], Material.Granite, Tier.Mid);

    // 96 in square outside, 24 in deep legs. 5760 sq in = 40 sq ft. Two inside corners.
    private static Counter UShape() =>
        new(
            [new(0, 0), new(96, 0), new(96, 96), new(72, 96), new(72, 24), new(24, 24), new(24, 96), new(0, 96)],
            [EdgeType.Wall, EdgeType.Wall, EdgeType.Eased, EdgeType.Eased, EdgeType.Eased, EdgeType.Eased, EdgeType.Eased, EdgeType.Wall],
            Square(8), [], Material.Quartz, Tier.Mid);

    // ---- Area ----

    [Fact]
    public void Rectangle_area_is_length_times_depth_in_sq_ft()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle());
        Assert.Equal(16, quote.AreaSqFt);
        Assert.Equal(1360m, quote.Total); // 16 x $85
    }

    [Fact]
    public void Area_rounds_up_to_whole_sq_ft()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle(width: 100)); // 2400 sq in = 16.67 sq ft
        Assert.Equal(17, quote.AreaSqFt);
    }

    [Fact]
    public void L_shape_area_is_32_sq_ft()
    {
        Quote quote = QuoteCalculator.Calculate(LShape());
        Assert.Equal(32, quote.AreaSqFt);
        Assert.Equal(2560m, quote.Total); // 32 x $80 granite mid
    }

    [Fact]
    public void U_shape_area_is_40_sq_ft()
    {
        Quote quote = QuoteCalculator.Calculate(UShape());
        Assert.Equal(40, quote.AreaSqFt);
        Assert.Equal(3400m, quote.Total); // 40 x $85
    }

    [Fact]
    public void Point_order_does_not_change_the_price()
    {
        Counter clockwise = Rectangle();
        Counter reversed = clockwise with { Points = clockwise.Points.AsEnumerable().Reverse().ToList() };
        Assert.Equal(QuoteCalculator.Calculate(clockwise).Total, QuoteCalculator.Calculate(reversed).Total);
    }

    // ---- Material ----

    [Theory]
    [InlineData(Material.Granite, Tier.Entry, 800)]
    [InlineData(Material.Granite, Tier.Premium, 1760)]
    [InlineData(Material.Quartz, Tier.Entry, 960)]
    [InlineData(Material.Marble, Tier.Mid, 2080)]
    [InlineData(Material.Quartzite, Tier.Premium, 2080)]
    public void Material_and_tier_set_the_rate(Material material, Tier tier, int expected)
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle(material: material, tier: tier));
        Assert.Equal((decimal)expected, quote.Total);
    }

    // ---- Edges ----

    [Fact]
    public void Eased_and_wall_edges_cost_nothing_extra()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle());
        Assert.Single(quote.Lines);
    }

    [Fact]
    public void Wall_edges_are_never_charged()
    {
        Counter allWalls = Rectangle(edges: [EdgeType.Wall, EdgeType.Wall, EdgeType.Wall, EdgeType.Wall]);
        Assert.Equal(1360m, QuoteCalculator.Calculate(allWalls).Total);
    }

    [Fact]
    public void Exposed_edges_are_charged_per_linear_foot_by_type()
    {
        // Front 96 in = 8 ft of ogee at $20. Two ends 24 in each = 4 ft of half bullnose at $6.
        Counter counter = Rectangle(edges: [EdgeType.Wall, EdgeType.HalfBullnose, EdgeType.Ogee, EdgeType.HalfBullnose]);
        Quote quote = QuoteCalculator.Calculate(counter);

        Assert.Equal(1360m + 160m + 24m, quote.Total);
        QuoteLine ogee = Assert.Single(quote.Lines, l => l.Label == "Ogee edge");
        Assert.Equal(8m, ogee.Quantity);
        Assert.Equal(160m, ogee.Amount);
    }

    // ---- Cutouts ----

    [Fact]
    public void First_sink_cutout_is_included()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle(cutouts: [CutoutType.SinkUndermount]));
        Assert.Equal(1360m, quote.Total);
    }

    [Fact]
    public void Second_sink_extra_faucet_holes_and_cooktop_are_charged()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle(cutouts: [
            CutoutType.SinkUndermount, CutoutType.SinkUndermount,
            CutoutType.FaucetHole, CutoutType.FaucetHole, CutoutType.FaucetHole,
            CutoutType.Cooktop]));

        // $200 second sink + 2 extra holes at $50 + $175 cooktop
        Assert.Equal(1360m + 200m + 100m + 175m, quote.Total);
    }

    [Fact]
    public void Farmhouse_sink_pays_its_upcharge_even_as_the_first_sink()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle(cutouts: [CutoutType.SinkFarmhouse]));
        Assert.Equal(1360m + 400m, quote.Total);
    }

    // ---- Corners ----

    [Fact]
    public void Radius_corners_are_charged_by_size()
    {
        List<Corner> corners = [new(CornerType.Radius, 2), new(CornerType.Radius, 5), new(), new()];
        Quote quote = QuoteCalculator.Calculate(Rectangle(corners: corners));
        Assert.Equal(1360m + 100m + 175m, quote.Total);
    }

    [Fact]
    public void Clipped_inside_corner_is_charged()
    {
        List<Corner> corners = Square(6);
        corners[3] = new Corner(CornerType.Clip);
        Quote quote = QuoteCalculator.Calculate(LShape(corners));
        Assert.Equal(2560m + 100m, quote.Total);
    }

    [Fact]
    public void Radius_on_an_inside_corner_is_rejected()
    {
        List<Corner> corners = Square(6);
        corners[3] = new Corner(CornerType.Radius, 2);
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(LShape(corners)));
    }

    [Fact]
    public void Clip_on_an_outside_corner_is_rejected()
    {
        List<Corner> corners = [new(CornerType.Clip), new(), new(), new()];
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(Rectangle(corners: corners)));
    }

    [Theory]
    [InlineData(1.0)]
    [InlineData(7.0)]
    public void Radius_outside_the_allowed_range_is_rejected(double radius)
    {
        List<Corner> corners = [new(CornerType.Radius, radius), new(), new(), new()];
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(Rectangle(corners: corners)));
    }

    // ---- Minimum charge ----

    [Fact]
    public void Small_job_is_raised_to_the_minimum_charge()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle(material: Material.Laminate)); // 16 x $35 = $560
        Assert.Equal(750m, quote.Total);
        Assert.Equal(190m, Assert.Single(quote.Lines, l => l.Label.StartsWith("Minimum")).Amount);
    }

    [Fact]
    public void Job_above_the_minimum_has_no_adjustment()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle());
        Assert.DoesNotContain(quote.Lines, l => l.Label.StartsWith("Minimum"));
    }

    // ---- Seams ----

    [Fact]
    public void Seam_estimate_counts_inside_corners()
    {
        Assert.Equal(0, QuoteCalculator.Calculate(Rectangle()).Seams);
        Assert.Equal(1, QuoteCalculator.Calculate(LShape()).Seams);
        Assert.Equal(2, QuoteCalculator.Calculate(UShape()).Seams);
    }

    [Fact]
    public void Run_longer_than_a_slab_adds_a_seam_and_a_warning()
    {
        Quote quote = QuoteCalculator.Calculate(Rectangle(width: 130));
        Assert.Equal(1, quote.Seams);
        Assert.Single(quote.Warnings);
    }

    // ---- Validation ----

    [Fact]
    public void Fewer_than_three_points_is_rejected()
    {
        Counter counter = new([new(0, 0), new(10, 0)], [EdgeType.Eased, EdgeType.Eased], Square(2), [], Material.Quartz);
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(counter));
    }

    [Fact]
    public void Edge_count_must_match_point_count()
    {
        Counter counter = Rectangle() with { Edges = [EdgeType.Eased] };
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(counter));
    }

    [Fact]
    public void Corner_count_must_match_point_count()
    {
        Counter counter = Rectangle() with { Corners = Square(3) };
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(counter));
    }

    [Fact]
    public void Outline_that_crosses_itself_is_rejected()
    {
        Counter bowTie = new(
            [new(0, 0), new(100, 60), new(100, 0), new(0, 40)],
            [EdgeType.Eased, EdgeType.Eased, EdgeType.Eased, EdgeType.Eased],
            Square(4), [], Material.Quartz);
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(bowTie));
    }

    [Fact]
    public void Zero_area_is_rejected()
    {
        Counter flat = Rectangle(depth: 0);
        Assert.Throws<InvalidCounterException>(() => QuoteCalculator.Calculate(flat));
    }

    // ---- API ----

    [Fact]
    public void Controller_returns_a_quote_for_a_valid_counter()
    {
        ActionResult<Quote> result = new QuoteController().Create(Rectangle());
        Assert.Equal(1360m, result.Value!.Total);
    }

    [Fact]
    public void Controller_returns_400_for_an_invalid_counter()
    {
        ActionResult<Quote> result = new QuoteController().Create(Rectangle(depth: 0));
        Assert.Equal(400, Assert.IsAssignableFrom<ObjectResult>(result.Result).StatusCode);
    }
}
