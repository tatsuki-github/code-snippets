from chunked import chunked

assert list(chunked(range(7), 3)) == [[0, 1, 2], [3, 4, 5], [6]]
assert list(chunked([], 3)) == []
print(list(chunked("abcde", 2)))
