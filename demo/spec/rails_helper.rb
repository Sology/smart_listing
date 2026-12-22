require "spec_helper"
ENV["RAILS_ENV"] = "test"
require_relative "../config/environment"
require "rspec/rails"

Rails.root.glob("spec/support/**/*.rb").sort.each { |file| require file }

ActiveRecord::Migration.maintain_test_schema!

RSpec.configure do |config|
  config.fixture_paths = [Rails.root.join("spec/fixtures")]
  config.global_fixtures = :all
  config.use_transactional_fixtures = true
  config.filter_rails_from_backtrace!
end
