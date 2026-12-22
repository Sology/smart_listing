require "rails_helper"

RSpec.describe "The controls reload the list without the Apply button", :js, type: :system do
  def list(name)
    "[data-smart-listing='#{name}'][data-bound]"
  end

  def within_list(name, &block)
    within(list(name), &block)
  end

  def expect_rows(name, ids)
    expect(ids).to be_present
    in_order = ids.map { |id| "[data-smart-listing-row='#{id}']" }.join(" + ")

    expect(page).to have_css("#{list(name)} [data-smart-listing-row]", count: ids.size)
    expect(page).to have_css("#{list(name)} #{in_order}")
  end

  def expect_query(expected)
    expect(page).to have_current_path(%r{\A/}) { |url| Rack::Utils.parse_nested_query(url.query) == expected }
  end

  def visit_lists(params = {})
    visit root_path(params)
    expect(page).to have_css(list("tickets")).and have_css(list("users"))
  end

  def newest_tickets(scope = Ticket.all, page: 1, per_page: 25)
    scope.order(created_at: :desc).offset((page - 1) * per_page).limit(per_page).ids
  end

  def tickets_with(text)
    Ticket.where("title LIKE ?", "%#{text}%")
  end

  def history_length
    page.evaluate_script("history.length")
  end

  def paths_requested(&block)
    paths = []
    record = ->(*, payload) { paths << payload[:path] }
    ActiveSupport::Notifications.subscribed(record, "process_action.action_controller", &block)
    paths
  end

  before do
    page.driver.browser.evaluate_on_new_document(<<~JS)
      document.addEventListener("smart-listing:connect", (event) => event.target.setAttribute("data-bound", ""))
    JS
  end

  describe "each control shows its rows and its URL" do
    {
      "search" => [-> { fill_in "Search", with: "faktura" }, { "q" => "faktura" },
                   -> { newest_tickets(tickets_with("faktura")) }],
      "a select" => [-> { select "Pending", from: "Status" }, { "status" => "pending" },
                     -> { newest_tickets(Ticket.where(status: "pending")) }],
      "a radio button" => [-> { choose "High" }, { "priority" => "high" },
                           -> { newest_tickets(Ticket.where(priority: "high")) }],
      "a checkbox" => [-> { check "Billing" }, { "tags" => ["billing"] },
                       -> { newest_tickets(Ticket.where(id: Ticket.all.select { |t| t.tags.include?("billing") })) }],
      "per page" => [-> { select "10", from: "Per page" }, { "per_page" => "10" }, -> { newest_tickets(per_page: 10) }]
    }.each do |control, (action, params, rows)|
      it "#{control} goes to page 1 of the new rows" do
        visit_lists(tickets: { page: 3 }, users: { role: "agent" })

        within_list("tickets") { instance_exec(&action) }

        expect_query("tickets" => params, "users" => { "role" => "agent" })
        expect_rows("tickets", instance_exec(&rows))
      end
    end

    it "a page link keeps the filters" do
      visit_lists(tickets: { status: "open" }, users: { role: "agent" })

      within_list("tickets") { click_link "2", exact: true }

      expect_query("tickets" => { "status" => "open", "page" => "2" }, "users" => { "role" => "agent" })
      expect_rows("tickets", newest_tickets(Ticket.where(status: "open"), page: 2))
    end

    it "reset clears its own list and empties the fields" do
      visit_lists(tickets: { q: "faktura", status: "open", priority: "high", tags: ["bug"], per_page: 10 },
                  users: { role: "agent", page: 2 })

      within_list("tickets") { click_link "Reset" }

      expect_query("users" => { "role" => "agent", "page" => "2" })
      expect_rows("tickets", newest_tickets)
      within_list("tickets") do
        expect(page).to have_field("Search", with: "").and have_select("Status", selected: "Any")
        expect(page).to have_checked_field("Any").and have_unchecked_field("Bug")
        expect(page).to have_select("Per page", selected: "25")
      end
      within_list("users") { expect(page).to have_select("Role", selected: "Agent") }
    end
  end

  it "sends one request for five typed characters and adds no history entry" do
    visit_lists

    paths = paths_requested do
      expect do
        search = within_list("tickets") { find_field("Search") }
        "faktu".each_char do |letter|
          search.send_keys(letter)
          sleep 0.05
        end
        expect_rows("tickets", newest_tickets(tickets_with("faktu")))
      end.not_to change { history_length }
    end

    expect(paths.map { |path| CGI.unescape(path) }).to eq(["/?tickets[q]=faktu"])
  end

  it "adds one history entry for a filter, and Back shows the previous rows and field" do
    visit_lists(tickets: { status: "open" })

    expect do
      within_list("tickets") { select "Pending", from: "Status" }
      expect_rows("tickets", newest_tickets(Ticket.where(status: "pending")))
    end.to change { history_length }.by(1)

    page.go_back

    expect_query("tickets" => { "status" => "open" })
    expect_rows("tickets", newest_tickets(Ticket.where(status: "open")))
    within_list("tickets") do
      expect(page).to have_select("Status", selected: "Open")
      click_link "2", exact: true
    end
    expect_query("tickets" => { "status" => "open", "page" => "2" })
    expect_rows("tickets", newest_tickets(Ticket.where(status: "open"), page: 2))
  end
end
