require "capybara/cuprite"

# System specs run without JavaScript, on rack_test. Tag an example `:js` to run it in headless Chrome.
RSpec.configure do |config|
  config.before(:each, type: :system) do |example|
    if example.metadata[:js]
      # Chrome's sandbox does not start on the CI runner.
      browser_options = ENV["CI"] ? { "no-sandbox" => nil } : {}
      driven_by :cuprite, options: { js_errors: true, process_timeout: 30, browser_options: browser_options }
    else
      driven_by :rack_test
    end
  end
end
