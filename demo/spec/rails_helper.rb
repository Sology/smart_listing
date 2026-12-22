require "spec_helper"
ENV["RAILS_ENV"] = "test"
require_relative "../config/environment"
require "rspec/rails"

Rails.root.glob("spec/support/**/*.rb").sort.each { |file| require file }

RSpec.configure do |config|
  config.use_transactional_fixtures = true
  config.filter_rails_from_backtrace!
end
