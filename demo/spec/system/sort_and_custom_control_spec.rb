require "rails_helper"

RSpec.describe "Sorting and custom controls", :js, type: :system do
  def mark_bound_lists_in_every_document
    page.driver.browser.evaluate_on_new_document(<<~JS)
      document.addEventListener("smart-listing:connect", (event) => event.target.setAttribute("data-bound", ""))
    JS
  end

  def remove_server_aria_sort_before_the_package_runs
    page.driver.browser.evaluate_on_new_document(<<~JS)
      document.addEventListener("readystatechange", () => {
        if (document.readyState !== "interactive") return
        const marked = document.querySelectorAll("[aria-sort]")
        marked.forEach((element) => element.removeAttribute("aria-sort"))
        document.documentElement.setAttribute("data-removed-aria-sort", marked.length)
      })
    JS
  end

  def have_bound_results(name, **metadata)
    attributes = metadata.map { |key, value| "[data-smart-listing-#{key}='#{value}']" }.join
    have_css("[data-smart-listing='#{name}'][data-bound] ##{name}_results#{attributes}")
  end

  def have_sorted_column(name, heading, direction)
    have_css("[data-smart-listing='#{name}'][data-bound] th[aria-sort='#{direction}']", text: heading)
  end

  def within_list(name, &block)
    within("[data-smart-listing='#{name}']", &block)
  end

  def query_params
    Rack::Utils.parse_nested_query(URI(page.current_url).query)
  end

  def row_ids(name)
    page.all("[data-smart-listing='#{name}'] [data-smart-listing-row]").map { |row| row["data-smart-listing-row"].to_i }
  end

  def sorted_columns(name)
    page.all("[data-smart-listing='#{name}'] th[aria-sort]").map { |th| [th.text, th["aria-sort"]] }
  end

  before { mark_bound_lists_in_every_document }

  describe "AC-16: a sort control toggles direction and sets aria-sort on the sorted column" do
    it "AC-16: sorts ascending on the first click and descending on the second" do
      visit root_path
      expect(page).to have_bound_results("tickets")

      within_list("tickets") { click_link "Title" }
      expect(page).to have_sorted_column("tickets", "Title", "ascending")
      expect(sorted_columns("tickets")).to eq([%w[Title ascending]])
      expect(row_ids("tickets")).to eq(Ticket.order(:title, :id).limit(25).ids)
      expect(query_params).to eq("tickets" => { "sort" => "title", "direction" => "asc" })

      within_list("tickets") { click_link "Title" }
      expect(page).to have_sorted_column("tickets", "Title", "descending")
      expect(sorted_columns("tickets")).to eq([%w[Title descending]])
      expect(row_ids("tickets")).to eq(Ticket.order(title: :desc, id: :asc).limit(25).ids)
      expect(query_params).to eq("tickets" => { "sort" => "title", "direction" => "desc" })
    end

    it "AC-16: takes the search text that was typed and not applied" do
      found = Ticket.where("title LIKE '%order%'")
      visit root_path
      expect(page).to have_bound_results("tickets")

      within_list("tickets") do
        fill_in "Search", with: "order"
        click_link "Title"
      end

      expect(page).to have_sorted_column("tickets", "Title", "ascending")
      expect(page).to have_bound_results("tickets", total: found.count)
      expect(query_params).to eq("tickets" => { "q" => "order", "sort" => "title", "direction" => "asc" })
      expect(row_ids("tickets")).to eq(found.order(:title, :id).limit(25).ids)
    end

    it "AC-16: marks the sorted column where the server's aria-sort is gone" do
      remove_server_aria_sort_before_the_package_runs
      visit root_path(tickets: { sort: "title", direction: "desc" })

      expect(page).to have_css("html[data-removed-aria-sort='2']")
      expect(page).to have_bound_results("tickets").and have_bound_results("users")
      expect(sorted_columns("tickets")).to eq([%w[Title descending]])
      expect(sorted_columns("users")).to eq([%w[Name ascending]])
    end
  end

  describe "AC-17: an element the package does not know joins the list state with no JavaScript" do
    let(:open_tickets) { Ticket.where(status: "open") }

    def replace_status_select(html)
      visit root_path
      expect(page).to have_bound_results("tickets")
      page.execute_script("document.getElementById('tickets_status').outerHTML = arguments[0]", html)
    end

    def expect_only_the_open_tickets_after_apply
      within_list("tickets") { click_button "Apply" }

      expect(page).to have_bound_results("tickets", total: open_tickets.count)
      expect(query_params).to eq("tickets" => { "status" => "open" })
      expect(row_ids("tickets")).to eq(open_tickets.order(created_at: :desc).limit(25).ids)
    end

    it "AC-17: a native field with an unknown control kind" do
      replace_status_select(<<~HTML)
        <input name="tickets[status]" value="open" data-smart-listing-control="ticket-status">
      HTML

      expect_only_the_open_tickets_after_apply
    end

    it "AC-17: an unregistered element with a value attribute" do
      replace_status_select(<<~HTML)
        <ticket-status name="tickets[status]" value="open" data-smart-listing-control="ticket-status"></ticket-status>
      HTML

      expect_only_the_open_tickets_after_apply
    end
  end
end
