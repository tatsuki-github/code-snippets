fun main() {
    var calls = 0
    val result = retry(attempts = 4, baseDelayMs = 1) {
        calls++
        if (calls < 3) error("temporary failure")
        "ok"
    }
    println("$result after $calls calls")
}
