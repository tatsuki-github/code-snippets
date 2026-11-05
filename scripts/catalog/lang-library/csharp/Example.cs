using System;

var calls = 0;
var result = await Retry.RunAsync(
    (attempt, ct) =>
    {
        calls++;
        if (calls < 3) throw new InvalidOperationException("temporary failure");
        return System.Threading.Tasks.Task.FromResult("ok");
    },
    attempts: 4,
    baseDelay: TimeSpan.FromMilliseconds(1));
Console.WriteLine($"{result} after {calls} calls");
