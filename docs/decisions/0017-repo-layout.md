# Repo layout: gem, JS package and demo app in one repo

Date: 2026-12-08 · Status: accepted (project owner, SL-5, 2026-12-08) · Issue: SL-67

## Decision

```
smart_listing/
├── package.json, package-lock.json   npm package, managed with npm, in the repo root
├── app/javascript/smart_listing/     package sources (core, built-in adapters, smart_listing/stimulus entry)
├── app/assets/javascripts/           prebuilt file for importmap, shipped in the gem
├── demo/                             standalone Rails app: two lists, every control, the stub controller (section 14)
│   └── spec/system, spec/requests    RSpec + Cuprite; rack_test for the no-JavaScript checks
├── lib/, app/views/, app/assets/javascripts/smart_listing.coffee.erb
│                                     the 1.x gem, untouched in M1
└── spec/dummy/                       the 1.x test app, untouched in M1
```

- The JS package follows the `turbo-rails` model named in section 12: sources under `app/javascript`, one build, the prebuilt file shipped in the gem; npm publishes only the files listed in `package.json` `files`.
- `demo/` is a full Rails app that runs on its own: Ruby 3.4.9, current Rails 8, turbo-rails with Turbo 8, Stimulus, SQLite with fixtures. It is a deliverable the project owner spot-checks, and in step 8 of section 14 it becomes the integration test against the real gem.
- The 1.x code (CoffeeScript, `*.js.erb` views, Kaminari views, `spec/dummy`) stays as it is. Removing it belongs to the rewrite of the gem's Ruby side, not to M1. Until then the repo holds two Rails apps: `spec/dummy` for 1.x, `demo/` for 2.0.
- Tests in `demo/` use RSpec, the framework the repo already uses (`rspec-rails` in the gemspec), so the backend developer runs the same suite against the real gem.

## Rejected

- Separate `package/` directory with its own `package.json` and a copy step into the gem: two builds to keep in sync, and not the model section 12 names.
- Demo app as `spec/dummy` or `test/dummy`: an engine test helper, harder to run on its own, and it reads as a support file rather than a deliverable.
- Minitest in `demo/`: a second test framework next to the repo's RSpec.
- Removing the 1.x code in M1: out of scope and blocks nothing.
