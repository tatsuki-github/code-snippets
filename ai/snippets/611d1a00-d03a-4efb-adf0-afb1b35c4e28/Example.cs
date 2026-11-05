using System;

var bucket = new TokenBucket(ratePerSecond: 5, capacity: 2);
Console.WriteLine($"{bucket.TryAcquire()} {bucket.TryAcquire()} {bucket.TryAcquire()}"); // True True False
