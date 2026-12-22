require "rails_helper"

RSpec.describe "AC-41 / spike 1: lists loaded with Turbo.visit", :js, type: :system do
  def list(name)
    "[data-smart-listing='#{name}']"
  end

  def within_list(name, &block)
    within(list(name), &block)
  end

  def expect_rows(name, ids)
    in_order = ids.map { |id| "[data-smart-listing-row='#{id}']" }.join(" + ")

    expect(page).to have_css("#{list(name)} [data-smart-listing-row]", count: ids.size)
    expect(page).to have_css("#{list(name)} #{in_order}")
  end

  def expect_query(expected)
    expect(page).to have_current_path(%r{\A/frame}) { |url| Rack::Utils.parse_nested_query(url.query) == expected }
  end

  def visit_frame_page
    visit "/frame"
    expect(page).to have_css("html[data-turbo-loaded]")
  end

  def finish_visit
    page.execute_script("delete document.documentElement.dataset.turboLoaded")
    yield
    expect(page).to have_css("html[data-turbo-loaded]")
  end

  def newest_tickets(scope = Ticket.all, page: 1)
    scope.order(created_at: :desc).offset((page - 1) * 25).limit(25).ids
  end

  def pending_tickets
    Ticket.where(status: "pending")
  end

  def users_by_name(direction = :asc, scope = User.all)
    scope.order(name: direction).limit(10).ids
  end

  def go_to_tickets_page_2(scope = Ticket.all)
    finish_visit { within_list("tickets") { click_link "2", exact: true } }
    expect_rows("tickets", newest_tickets(scope, page: 2))
  end

  def sort_users_by_name_descending
    finish_visit { within_list("users") { click_link "Name" } }
    expect_rows("users", users_by_name(:desc))
  end

  def filter_pending_tickets
    finish_visit { within_list("tickets") { select "Pending", from: "Status" } }
    expect_rows("tickets", newest_tickets(pending_tickets))
  end

  def history_length
    page.evaluate_script("history.length")
  end

  def field_values
    page.evaluate_script(<<~JS)
      Array.from(document.querySelectorAll("input[data-smart-listing-control], select[data-smart-listing-control]"),
        (field) => [field.name, field.value, field.checked === true])
    JS
  end

  let(:users_descending) { { "sort" => "name", "direction" => "desc" } }

  before do
    page.driver.browser.evaluate_on_new_document(<<~JS)
      document.addEventListener("turbo:load", () => { document.documentElement.dataset.turboLoaded = "" })
    JS
  end

  it "G1: adds one history entry per visit, and none while the search is typed" do
    visit_frame_page
    page.execute_script("window.sameDocument = true")

    expect { go_to_tickets_page_2 }.to change { history_length }.by(1)
    expect { sort_users_by_name_descending }.to change { history_length }.by(1)
    expect { filter_pending_tickets }.to change { history_length }.by(1)

    search = within_list("tickets") { find_field("Search") }
    expect do
      %w[f fa fak].each do |typed|
        finish_visit { search.send_keys(typed[-1]) }
        expect_query("tickets" => { "status" => "pending", "q" => typed }, "users" => users_descending)
      end
      expect_rows("tickets", newest_tickets(pending_tickets.where("title LIKE '%fak%'")))
    end.not_to change { history_length }

    expect(page.evaluate_script("window.sameDocument")).to be(true)
  end

  it "G2: keeps the parameters of both lists in the URL" do
    visit_frame_page

    go_to_tickets_page_2
    sort_users_by_name_descending
    expect_query("tickets" => { "page" => "2" }, "users" => users_descending)

    filter_pending_tickets
    expect_query("tickets" => { "status" => "pending" }, "users" => users_descending)
    expect_rows("users", users_by_name(:desc))
  end

  it "G3: restores both lists going back and forward" do
    states = [
      [{}, newest_tickets, users_by_name, "Any"],
      [{ "tickets" => { "page" => "2" } }, newest_tickets(page: 2), users_by_name, "Any"],
      [{ "tickets" => { "page" => "2" }, "users" => users_descending },
       newest_tickets(page: 2), users_by_name(:desc), "Any"],
      [{ "tickets" => { "status" => "pending" }, "users" => users_descending },
       newest_tickets(pending_tickets), users_by_name(:desc), "Pending"]
    ]
    expect_state = lambda do |(query, tickets, users, status)|
      expect_query(query)
      expect_rows("tickets", tickets)
      expect_rows("users", users)
      within_list("tickets") { expect(page).to have_select("Status", selected: status) }
    end

    visit_frame_page
    go_to_tickets_page_2
    sort_users_by_name_descending
    filter_pending_tickets
    expect_state.call(states.last)

    states[0...-1].reverse_each do |state|
      finish_visit { page.go_back }
      expect_state.call(state)
    end
    states.drop(1).each do |state|
      finish_visit { page.go_forward }
      expect_state.call(state)
    end
  end

  it "G2, G3: keeps the sort when the form is submitted with Enter or Apply" do
    by_title = Ticket.where("title LIKE '%fak%'").order(title: :asc).limit(25).ids
    sorted_search = { "tickets" => { "sort" => "title", "direction" => "asc", "q" => "fak" } }
    visit_frame_page
    finish_visit { within_list("tickets") { click_link "Title" } }
    expect_rows("tickets", Ticket.order(title: :asc).limit(25).ids)
    page.execute_script(<<~JS)
      window.searchLoads = 0
      document.addEventListener("turbo:before-fetch-request", ({ detail }) => {
        const prefetch = detail.fetchOptions.headers["X-Sec-Purpose"] === "prefetch"
        if (!prefetch && detail.url.search.includes("fak")) window.searchLoads += 1
      })
    JS

    expect do
      finish_visit { within_list("tickets") { find_field("Search").send_keys("fak", :enter) } }
      expect_query(sorted_search)
      expect_rows("tickets", by_title)
      sleep 0.6
    end.to change { history_length }.by(1)
    expect(page.evaluate_script("window.searchLoads")).to eq(1)

    finish_visit { within_list("tickets") { click_button "Apply" } }
    expect_query(sorted_search)
    expect_rows("tickets", by_title)
  end

  it "G4: shows the same view when its URL is opened in a new window" do
    matching_users = users_by_name(:desc, User.where("name LIKE '%an%' OR email LIKE '%an%'"))
    visit_frame_page

    filter_pending_tickets
    go_to_tickets_page_2(pending_tickets)
    sort_users_by_name_descending
    finish_visit { within_list("users") { fill_in "Search", with: "an" } }
    expect_rows("users", matching_users)
    expect_query("tickets" => { "status" => "pending", "page" => "2" }, "users" => users_descending.merge("q" => "an"))
    url = page.current_url
    fields = field_values

    within_window(open_new_window) do
      visit url

      expect_rows("tickets", newest_tickets(pending_tickets, page: 2))
      expect_rows("users", matching_users)
      expect(field_values).to eq(fields)
    end
  end

  it "G5: leaves every fetch and history call to Turbo" do
    page.driver.browser.evaluate_on_new_document(<<~'JS')
      window.calls = { fetch: [], pushState: [], replaceState: [] }
      for (const [owner, name] of [[window, "fetch"], [history, "pushState"], [history, "replaceState"]]) {
        const original = owner[name]
        owner[name] = function (...args) {
          window.calls[name].push(new Error().stack.split("\n")[2])
          return original.apply(this, args)
        }
      }
    JS
    visit_frame_page

    go_to_tickets_page_2
    filter_pending_tickets
    finish_visit { within_list("tickets") { fill_in "Search", with: "fak" } }
    expect_rows("tickets", newest_tickets(pending_tickets.where("title LIKE '%fak%'")))

    calls = page.evaluate_script("window.calls")
    expect(calls.keys).to contain_exactly("fetch", "pushState", "replaceState")
    expect(calls.values).to all(be_present)
    expect(calls.values.flatten).to all(include("/assets/turbo.min"))
  end
end
