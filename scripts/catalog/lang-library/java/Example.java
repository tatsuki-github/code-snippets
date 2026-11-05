import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

public class Example {
    public static void main(String[] args) throws Exception {
        AtomicInteger calls = new AtomicInteger();
        String result = Retry.run(4, Duration.ofMillis(1), Duration.ofSeconds(1), () -> {
            if (calls.incrementAndGet() < 3) throw new IllegalStateException("temporary failure");
            return "ok";
        });
        System.out.println(result + " after " + calls.get() + " calls");
    }
}
