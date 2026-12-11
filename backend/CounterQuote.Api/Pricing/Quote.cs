namespace CounterQuote.Api.Pricing;

public record QuoteLine(string Label, decimal Quantity, string Unit, decimal Rate, decimal Amount);

public record Quote(
    int AreaSqFt,
    List<QuoteLine> Lines,
    decimal Total,
    int Seams,
    List<string> Warnings);

public class InvalidCounterException(string message) : Exception(message);
