using CounterQuote.Api.Pricing;
using Microsoft.AspNetCore.Mvc;

namespace CounterQuote.Api.Controllers;

[ApiController]
[Route("api/quote")]
public class QuoteController : ControllerBase
{
    [HttpPost]
    public ActionResult<Quote> Create(Counter counter)
    {
        try
        {
            return QuoteCalculator.Calculate(counter);
        }
        catch (InvalidCounterException e)
        {
            // Same shape as model-state errors, so api.ts shows the message as is.
            return ValidationProblem(new ValidationProblemDetails(
                new Dictionary<string, string[]> { ["counter"] = [e.Message] }));
        }
    }
}
