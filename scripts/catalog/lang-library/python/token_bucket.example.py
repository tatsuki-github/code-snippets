from token_bucket import TokenBucket

now = [0.0]
bucket = TokenBucket(rate=1, capacity=2, clock=lambda: now[0])
assert bucket.try_acquire() and bucket.try_acquire()
assert not bucket.try_acquire()
assert abs(bucket.wait_time() - 1.0) < 1e-9
now[0] = 1.0
assert bucket.try_acquire()
print("token bucket ok")
