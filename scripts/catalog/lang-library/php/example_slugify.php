<?php

declare(strict_types=1);

require __DIR__ . '/slugify.php';

echo slugify('Hello, World!') . "\n";        // hello-world
echo slugify('Crème Brûlée Recipe') . "\n"; // creme-brulee-recipe
