// このファイルを main.swift として Slugify.swift と一緒にコンパイルする。
let greeting = "Hello, World!".slugified
let recipe = "Crème Brûlée Recipe".slugified
precondition(greeting == "hello-world")
precondition(recipe == "creme-brulee-recipe")
precondition("Cre\u{301}me / 123".slugified == "creme-123")
print(greeting)
print(recipe)
