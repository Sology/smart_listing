require "rails_helper"

RSpec.describe "The list state and the URL", :js, type: :system do
  def mark_bound_lists_in_every_document
    page.driver.browser.evaluate_on_new_document(<<~JS)
      document.addEventListener("smart-listing:connect", (event) => event.target.setAttribute("data-bound", ""))
    JS
  end

  def have_bound_results(name, **metadata)
    attributes = metadata.map { |key, value| "[data-smart-listing-#{key}='#{value}']" }.join
    have_css("[data-smart-listing='#{name}'][data-bound] ##{name}_results#{attributes}")
  end

  def within_list(name, &block)
    within("[data-smart-listing='#{name}']", &block)
  end

  def query_params
    Rack::Utils.parse_nested_query(URI(page.current_url).query)
  end

  def row_ids(name)
    page.all("[data-smart-listing='#{name}'] [data-smart-listing-row]").map { |row| row["data-smart-listing-row"] }
  end

  def control_values
    page.evaluate_script(<<~JS)
      Array.from(
        document.querySelectorAll("[data-smart-listing] :is(input, select, textarea)[data-smart-listing-control]"),
        (control) => [control.name, control.value, control.checked === true],
      )
    JS
  end

  def shown_sort_and_page
    page.all("[data-smart-listing] :is(th[aria-sort], [aria-current='page'])").map { |el| [el.text, el["aria-sort"]] }
  end

  def shown_lists
    {
      rows: %w[tickets users].to_h { |name| [name, row_ids(name)] },
      controls: control_values,
      sort_and_page: shown_sort_and_page
    }
  end

  def expect_a_new_tab_to_show_the_same_lists
    shown = shown_lists
    url = page.current_url
    expect(shown[:rows].values).to all(be_present)

    Capybara.using_session("new tab") do
      visit url
      expect(page).to have_css("[data-smart-listing-results]", count: 2)
      expect(shown_lists).to eq(shown)
    end
  end

  def tickets_tagged(tag, scope = Ticket.all)
    tickets_tagged_any([tag], scope)
  end

  def tickets_tagged_any(tags, scope = Ticket.all)
    scope.count { |ticket| ticket.tags.intersect?(tags) }
  end

  def change_list(name, change, total)
    expect(page).not_to have_bound_results(name, total: total)
    within_list(name) { instance_exec(&change) }
    expect(page).to have_bound_results(name, total: total)
  end

  before { mark_bound_lists_in_every_document }

  describe "AC-06: the current URL opened in a new tab shows the same rows and control values" do
    it "AC-06: after changes of search, filters, per page, sort and page on two lists" do
      found = Ticket.where("title LIKE '%order%'")
      open_tickets = found.where(status: "open")
      urgent = open_tickets.where(priority: "high")
      filtered = tickets_tagged("billing", urgent)
      visit root_path
      expect(page).to have_bound_results("tickets").and have_bound_results("users")

      change_list("tickets", -> { fill_in "Search", with: "order" }, found.count)
      change_list("tickets", -> { select "Open", from: "Status" }, open_tickets.count)
      change_list("tickets", -> { choose "High" }, urgent.count)
      change_list("tickets", -> { check "Billing" }, filtered)

      within_list("tickets") { select "10", from: "Per page" }
      expect(page).to have_bound_results("tickets", total: filtered, pages: filtered.fdiv(10).ceil)

      within_list("tickets") { click_link "Title" }
      expect(page).to have_css("[data-smart-listing='tickets'][data-bound] th[aria-sort='ascending']", text: "Title")

      within_list("tickets") { click_link "2", exact: true }
      expect(page).to have_bound_results("tickets", page: 2)

      change_list("users", -> { select "Agent", from: "Role" }, User.where(role: "agent").count)

      expect_a_new_tab_to_show_the_same_lists
    end

    it "AC-06: after several controls are changed and some of them cleared" do
      found = Ticket.where("title LIKE '%order%'")
      open_tickets = found.where(status: "open")
      urgent = open_tickets.where(priority: "high")
      either_tag = tickets_tagged_any(%w[billing bug], urgent)
      agents = User.where(role: "agent")
      visit root_path
      expect(page).to have_bound_results("tickets").and have_bound_results("users")

      [
        [-> { fill_in "Search", with: "order" }, found.count],
        [-> { select "Open", from: "Status" }, open_tickets.count],
        [-> { choose "High" }, urgent.count],
        [-> { check "Billing" }, tickets_tagged("billing", urgent)],
        [-> { check "Bug" }, either_tag]
      ].each { |change, total| change_list("tickets", change, total) }

      change_list("users", -> { select "Agent", from: "Role" }, agents.count)
      change_list("users", -> { select "No", from: "Active" }, agents.where(active: false).count)

      [
        [-> { fill_in "Search", with: "" },
         tickets_tagged_any(%w[billing bug], Ticket.where(status: "open", priority: "high"))],
        [-> { select "Any", from: "Status" }, tickets_tagged_any(%w[billing bug], Ticket.where(priority: "high"))],
        [-> { choose "Any" }, tickets_tagged_any(%w[billing bug])],
        [-> { uncheck "Bug" }, tickets_tagged("billing")]
      ].each { |change, total| change_list("tickets", change, total) }

      change_list("users", -> { select "Any", from: "Active" }, agents.count)

      expect_a_new_tab_to_show_the_same_lists
    end
  end

  describe "AC-12: a search, filter or per-page change goes back to page 1" do
    {
      "a search" => [-> { fill_in "Search", with: "faktura" }, { "q" => "faktura" }],
      "a filter" => [-> { select "Open", from: "Status" }, { "status" => "open" }],
      "a per-page change" => [-> { select "10", from: "Per page" }, { "per_page" => "10" }]
    }.each do |change, (action, params)|
      it "AC-12: after #{change}, the core's URL, unlike a plain form GET, has no empty or default parameter" do
        visit root_path(tickets: { page: 3 }, users: { role: "agent" })
        expect(page).to have_bound_results("tickets", page: 3)

        within_list("tickets") { instance_exec(&action) }

        expect(page).to have_bound_results("tickets", page: 1)
        expect(query_params).to eq("tickets" => params, "users" => { "role" => "agent" })
      end
    end
  end
end
