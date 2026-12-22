# smart_listing demo

A standalone Rails 8 app with two lists on one page, tickets and users, for the 2.0 frontend. It does not use the gem:
plain Ruby in `app/models/list_query.rb` plays the backend until the gem's Ruby side exists
(`docs/frontend-spec.md`, sections 13 and 14).

The lists on `/` use the `none` adapter: every control is a plain link or part of a GET form, and works without
JavaScript. With JavaScript, a change of a control reloads the list, without the Apply button.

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

## The page `/frame`

<http://localhost:3000/frame> has the same two lists in turbo-frames, each load being a
`Turbo.visit(url, { frame, action })`. It is the prototype of spike 1 (`docs/decisions/0007-spike-1-turbo-visit.md`).
Its script, `app/javascript/turbo_visit_prototype.js`, is not part of the package: the frame adapter replaces it in
milestone M2. Until then the package has no adapter `frame` registered, and the browser console warns about it.

## Test

```sh
bundle exec rspec
```

| Specs | Driver |
|---|---|
| `spec/system`, the default | `rack_test`: no browser and no JavaScript. `no_javascript_spec.rb` is the evidence for AC-02 |
| `spec/system`, examples tagged `:js` | Cuprite: headless Chrome. `controls_spec.rb` covers search, filters, page, per page and reset; `discovery_spec.rb` is the evidence for AC-04, `list_state_spec.rb` for AC-06 and AC-12, `turbo_visit_spec.rb` for AC-41 |
| `spec/requests`, `spec/models` | none. `stub_contract_spec.rb` is the evidence for AC-44 |

## The stub is the reference implementation of the server contract

This section is for the developer of the gem's Ruby side. The contract is `docs/frontend-spec.md`, section 13. The stub
satisfies it without any code from the gem (AC-45, checked in CI), so where the text leaves a doubt, look at what the
stub answers.

| File | What it does |
|---|---|
| `app/controllers/lists_controller.rb` | Reads the headers, rejects or answers, writes the log line |
| `app/models/list_contract.rb` | Says what in a list's parameters is outside the contract |
| `app/models/list_query.rb` | Filters, sorts and pages the rows; gives the total, the page and the page count |
| `app/models/ticket_list.rb`, `user_list.rb` | One list each: filters, sortable columns, defaults, choices per page |
| `app/helpers/lists_helper.rb` | The links and hidden inputs, without empty values and defaults |
| `app/views/lists/_root.html.erb`, `_results.html.erb` | The skeleton, and the results with their metadata |

### Responses

| Request | Answer |
|---|---|
| Neither header | The full page with both lists |
| `X-Smart-Listing: tickets` | The full page with only that list |
| `Turbo-Frame: tickets_results`, with or without `X-Smart-Listing: tickets` | Only `<turbo-frame id="tickets_results">`, in the minimal layout of turbo-rails |

A list that is not in the answer is not queried. Row operations, bulk actions and broadcast are not in the stub yet.

### What is rejected

The answer is 400 in plain text, one violation a line, for:

- a name under the list's namespace that is neither a reserved parameter nor a filter of the list: `tickets[foo]=x`;
- the wrong shape: `tickets=x`, `tickets[q][]=x`, `tickets[tags]=x`;
- a bad value of a reserved parameter: `tickets[page]=0`, or a `sort`, `direction` or `per_page` the list does not have;
- `sort` without `direction`, or the reverse;
- an empty or default value in a request with `X-Smart-Listing`: the package never sends them;
- a `Turbo-Frame` or `X-Smart-Listing` that names no list here, or two that name different lists.

Accepted: empty and default values without `X-Smart-Listing`, because the form without JavaScript sends them; any search
text and filter value; a page past the last, which has no rows. Ignored: other namespaces, top-level parameters and the
parameters of a list that is not in the answer.

### The request log

Each request writes one line to the Rails log, `log/development.log` for a local run:

```
[stub] accepted GET /?tickets[page]=2 Turbo-Frame="tickets_results" X-Smart-Listing="tickets"
[stub] rejected GET /?tickets[foo]=x Turbo-Frame=nil X-Smart-Listing=nil: tickets[foo] is not in the contract
```

To find the rejected ones after a run:

```sh
grep -F '[stub] rejected' log/development.log
```

A query string that Rails cannot parse, such as `tickets=x&tickets[a]=1`, is logged as rejected too, with Rails' message
in place of the violations. Its answer is the 400 of Rails itself, not the stub's plain text.
