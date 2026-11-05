public class ExampleTokenBucket {
    public static void main(String[] args) {
        TokenBucket bucket = new TokenBucket(5, 2);
        System.out.println(bucket.tryAcquire() + " " + bucket.tryAcquire() + " " + bucket.tryAcquire()); // true true false
    }
}
