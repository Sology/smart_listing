# The same rows as in the specs. Loading replaces the tables' content, so this can run again at any time.
ActiveRecord::FixtureSet.create_fixtures(Rails.root.join("spec/fixtures"), %w[tickets users])
