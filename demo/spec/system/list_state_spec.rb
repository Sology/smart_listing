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

  def apply(name)
    within_list(name) do
      yield
      click_button "Apply"
    end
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
    scope.count { |ticket| ticket.tags.include?(tag) }
  end

  before { mark_bound_lists_in_every_document }

  describe "AC-06: the current URL opened in a new tab shows the same rows and control values" do
    it "AC-06: after changes of search, filters, per page, sort and page on two lists" do
      found = Ticket.where("title LIKE '%order%'")
      filtered = tickets_tagged("billing", found.where(status: "open", priority: "high"))
      visit root_path
      expect(page).to have_bound_results("tickets").and have_bound_results("users")

      apply("tickets") { fill_in "Search", with: "order" }
      expect(page).to have_bound_results("tickets", total: found.count)

      apply("tickets") do
        select "Open", from: "Status"
        choose "High"
        check "Billing"
      end
      expect(page).to have_bound_results("tickets", total: filtered)

      apply("tickets") { select "10", from: "Per page" }
      expect(page).to have_bound_results("tickets", total: filtered, pages: filtered.fdiv(10).ceil)

      within_list("tickets") { click_link "Title" }
      expect(page).to have_css("[data-smart-listing='tickets'][data-bound] th[aria-sort='ascending']", text: "Title")

      within_list("tickets") { click_link "2", exact: true }
      expect(page).to have_bound_results("tickets", page: 2)

      apply("users") { select "Agent", from: "Role" }
      expect(page).to have_bound_results("users", total: User.where(role: "agent").count)

      expect_a_new_tab_to_show_the_same_lists
    end

    it "AC-06: after several controls are changed and some of them cleared" do
      found = Ticket.where("title LIKE '%order%'").where(status: "open", priority: "high")
      either_tag = found.count { |ticket| ticket.tags.intersect?(%w[billing bug]) }
      inactive_agents = User.where(role: "agent", active: false).count
      visit root_path
      expect(page).to have_bound_results("tickets").and have_bound_results("users")

      apply("tickets") do
        fill_in "Search", with: "order"
        select "Open", from: "Status"
        choose "High"
        check "Billing"
        check "Bug"
      end
      expect(page).to have_bound_results("tickets", total: either_tag)

      apply("users") do
        select "Agent", from: "Role"
        select "No", from: "Active"
      end
      expect(page).to have_bound_results("users", total: inactive_agents)

      apply("tickets") do
        fill_in "Search", with: ""
        select "Any", from: "Status"
        choose "Any"
        uncheck "Bug"
      end
      expect(page).to have_bound_results("tickets", total: tickets_tagged("billing"))

      apply("users") { select "Any", from: "Active" }
      expect(page).to have_bound_results("users", total: User.where(role: "agent").count)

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

        apply("tickets") { instance_exec(&action) }

        expect(page).to have_bound_results("tickets", page: 1)
        expect(query_params).to eq("tickets" => params, "users" => { "role" => "agent" })
      end
    end
  end
end
