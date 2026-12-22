class User < ApplicationRecord
  ROLES = %w[admin agent customer].freeze
end
