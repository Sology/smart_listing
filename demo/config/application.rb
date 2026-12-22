require_relative "boot"

require "rails"
require "active_model/railtie"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "action_cable/engine"

Bundler.require(*Rails.groups)

module Demo
  class Application < Rails::Application
    config.load_defaults 8.1

    built_package_dir = root.join("../app/assets/javascripts").expand_path
    config.assets.paths << built_package_dir
  end
end
