class Ticket < ApplicationRecord
  STATUSES = %w[open pending closed].freeze
  PRIORITIES = %w[low normal high].freeze
  TAGS = %w[billing delivery account bug].freeze
end
