# smart_listing demo

A standalone Rails 8 app with two lists on one page, tickets and users, for the 2.0 frontend. It does not use the gem:
plain Ruby in `app/models/list_query.rb` plays the backend until the gem's Ruby side exists
(`docs/frontend-spec.md`, sections 13 and 14).

Today the lists use the `none` adapter: every control is a plain link or part of a GET form, and works without
JavaScript.

The page loads the package through importmap from the built file, `app/assets/javascripts/smart_listing.esm.js` in the
repo root. After a change in the sources (`app/javascript/smart_listing/`), run `npm run build` in the repo root.

## Setup

You need Ruby 3.4.9 (see `.ruby-version`) and, for the browser specs, Chrome. Run every command in this directory: the
repo root has its own Gemfile, for the 1.x gem.

```sh
cd demo
bin/setup
```

`bin/setup` installs the gems, creates the SQLite database and fills it with 520 tickets and 240 users. The rows come from
`spec/fixtures`, so a local run and the specs see the same data. To get them back at any time: `bin/rails db:seed`.

## Run

```sh
bin/rails server
```

Then open <http://localhost:3000>.

## Test

```sh
bundle exec rspec
```

| Specs | Driver |
|---|---|
| `spec/system`, the default | `rack_test`: no browser and no JavaScript. `no_javascript_spec.rb` is the evidence for AC-02 |
| `spec/system`, examples tagged `:js` | Cuprite: headless Chrome. `discovery_spec.rb` is the evidence for AC-04 |
| `spec/requests`, `spec/models` | none |
