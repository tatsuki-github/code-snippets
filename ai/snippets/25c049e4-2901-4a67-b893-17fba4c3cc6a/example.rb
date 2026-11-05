# frozen_string_literal: true

require_relative 'slugify'

raise 'unexpected' unless Slugify.call('Hello, World!') == 'hello-world'
raise 'unexpected' unless Slugify.call('Crème Brûlée Recipe') == 'creme-brulee-recipe'

puts Slugify.call('Hello, World!')
