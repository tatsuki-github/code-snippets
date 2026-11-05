from slugify import slugify

assert slugify("Hello, World!") == "hello-world"
assert slugify("Crème Brûlée  Recipe") == "creme-brulee-recipe"
assert slugify("Python 入門 2026", allow_unicode=True) == "python-入門-2026"
assert slugify("a very long title for a blog post", max_length=15) == "a-very-long"
print(slugify("Hello, World!"))
