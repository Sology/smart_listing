require "rails_helper"

# AC-02: with JavaScript disabled, every control produces the correct page through plain links and form GET.
RSpec.describe "AC-02: the lists without JavaScript", type: :system do
  def within_list(name, &block)
    within("[data-smart-listing='#{name}']", &block)
  end

  def row_ids(name)
    page.all("[data-smart-listing='#{name}'] [data-smart-listing-row]").map { |row| row["data-smart-listing-row"].to_i }
  end

  def query_params(name)
    Rack::Utils.parse_nested_query(URI(page.current_url).query)[name]
  end

  def apply(name)
    within_list(name) do
      yield
      click_button "Apply"
    end
  end

  def newest_tickets(scope = Ticket.all)
    scope.order(created_at: :desc).limit(25).ids
  end

  def users_by_name(scope = User.all)
    scope.order(:name).limit(10).ids
  end

  it "shows both lists in their default state" do
    visit root_path

    expect(row_ids("tickets")).to eq(newest_tickets)
    expect(row_ids("users")).to eq(users_by_name)
  end

  describe "search" do
    it "shows the matching tickets and keeps the text" do
      visit root_path
      apply("tickets") { fill_in "Search", with: "FAKTURA" }

      expect(row_ids("tickets")).to eq(newest_tickets(Ticket.where("title LIKE '%faktura%'")))
      within_list("tickets") { expect(page).to have_field("Search", with: "FAKTURA") }
    end

    it "finds users by name and by email" do
      visit root_path
      apply("users") { fill_in "Search", with: "ania.lis@" }
      expect(row_ids("users")).to eq([User.find_by!(name: "Ania Lis").id])

      apply("users") { fill_in "Search", with: "ania lis" }
      expect(row_ids("users")).to eq([User.find_by!(name: "Ania Lis").id])
    end
  end

  describe "filter" do
    it "works as a select" do
      visit root_path
      apply("tickets") { select "Pending", from: "Status" }

      expect(row_ids("tickets")).to eq(newest_tickets(Ticket.where(status: "pending")))
      within_list("tickets") { expect(page).to have_select("Status", selected: "Pending") }
    end

    it "works as radio buttons" do
      visit root_path
      within_list("tickets") { expect(page).to have_checked_field("Any") }
      apply("tickets") { choose "High" }

      expect(row_ids("tickets")).to eq(newest_tickets(Ticket.where(priority: "high")))
      within_list("tickets") { expect(page).to have_checked_field("High") }

      apply("tickets") { choose "Any" }
      expect(row_ids("tickets")).to eq(newest_tickets)
    end

    it "works as a checkbox group" do
      visit root_path
      apply("tickets") do
        check "Billing"
        check "Bug"
      end

      matching = Ticket.order(created_at: :desc).select { |ticket| ticket.tags.intersect?(%w[billing bug]) }
      expect(row_ids("tickets")).to eq(matching.first(25).map(&:id))
      within_list("tickets") do
        expect(page).to have_checked_field("Billing").and have_checked_field("Bug")
        expect(page).to have_unchecked_field("Delivery").and have_unchecked_field("Account")
      end
    end

    it "filters users by role and by activity" do
      visit root_path
      apply("users") do
        select "Agent", from: "Role"
        select "No", from: "Active"
      end

      expect(row_ids("users")).to eq(users_by_name(User.where(role: "agent", active: false)))
      within_list("users") do
        expect(page).to have_select("Role", selected: "Agent").and have_select("Active", selected: "No")
      end
    end
  end

  describe "sort" do
    def sorted_columns(name)
      page.all("[data-smart-listing='#{name}'] th[aria-sort]").map { |th| [th.text, th["aria-sort"]] }
    end

    it "starts ascending on another column, then toggles" do
      visit root_path
      expect(sorted_columns("tickets")).to eq([%w[Created descending]])

      within_list("tickets") { click_link "Title" }
      expect(row_ids("tickets")).to eq(Ticket.order(:title).limit(25).ids)
      expect(sorted_columns("tickets")).to eq([%w[Title ascending]])

      within_list("tickets") { click_link "Title" }
      expect(row_ids("tickets")).to eq(Ticket.order(title: :desc).limit(25).ids)
      expect(sorted_columns("tickets")).to eq([%w[Title descending]])
    end

    it "toggles the column of the default sort" do
      visit root_path
      within_list("users") { click_link "Name" }

      expect(row_ids("users")).to eq(User.order(name: :desc).limit(10).ids)
      expect(sorted_columns("users")).to eq([%w[Name descending]])
    end

    it "keeps the page, the search and the filters" do
      visit root_path(tickets: { q: "faktura", status: "open", page: 2 })
      within_list("tickets") { click_link "Title" }

      expect(query_params("tickets")).to eq(
        "q" => "faktura", "status" => "open", "sort" => "title", "direction" => "asc", "page" => "2"
      )
    end
  end

  describe "page" do
    it "shows the page of the link and marks it as current" do
      visit root_path
      within_list("tickets") { click_link "2", exact: true }

      expect(row_ids("tickets")).to eq(Ticket.order(created_at: :desc).offset(25).limit(25).ids)
      within_list("tickets") { expect(page).to have_css("nav [aria-current='page']", exact_text: "2", count: 1) }
    end

    it "shows the page of the link on users" do
      visit root_path
      within_list("users") { click_link "2", exact: true }

      expect(row_ids("users")).to eq(User.order(:name).offset(10).limit(10).ids)
      within_list("users") { expect(page).to have_css("nav [aria-current='page']", exact_text: "2", count: 1) }
    end

    it "keeps the filters" do
      visit root_path(tickets: { tags: %w[bug billing], priority: "low" })
      within_list("tickets") { click_link "2", exact: true }

      expect(query_params("tickets")).to eq("tags" => %w[bug billing], "priority" => "low", "page" => "2")
    end

    it "answers a page past the last with no rows" do
      visit root_path(tickets: { page: 99 })

      expect(page.status_code).to eq(200)
      expect(row_ids("tickets")).to eq([])
      within_list("tickets") { expect(page).to have_text("No tickets") }
    end
  end

  it "changes the number of rows per page" do
    visit root_path
    apply("tickets") { select "10", from: "Per page" }

    expect(row_ids("tickets")).to eq(Ticket.order(created_at: :desc).limit(10).ids)
    within_list("tickets") { expect(page).to have_select("Per page", selected: "10") }

    apply("users") { select "50", from: "Per page" }

    expect(row_ids("users")).to eq(User.order(:name).limit(50).ids)
    within_list("users") { expect(page).to have_select("Per page", selected: "50") }
  end

  it "keeps the list's sort and drops its page when the form is submitted" do
    visit root_path(tickets: { sort: "title", direction: "desc", page: 3 })
    apply("tickets") { select "Open", from: "Status" }

    expect(row_ids("tickets")).to eq(Ticket.where(status: "open").order(title: :desc).limit(25).ids)
    expect(query_params("tickets")).to include("sort" => "title", "direction" => "desc")
    expect(query_params("tickets")).not_to have_key("page")
  end

  it "resets only its own list" do
    visit root_path(tickets: { q: "faktura", status: "open", sort: "title", direction: "asc", per_page: 10, page: 2 },
                    users: { role: "agent" })
    within_list("tickets") { click_link "Reset" }

    expect(row_ids("tickets")).to eq(newest_tickets)
    expect(query_params("tickets")).to be_nil
    expect(query_params("users")).to eq("role" => "agent")
    within_list("tickets") do
      expect(find_field("Search").value).to be_blank
      expect(page).to have_select("Status", selected: "Any")
    end
  end

  it "resets the users" do
    visit root_path(users: { q: "a", role: "agent", active: "true", sort: "email", direction: "desc", per_page: 25 },
                    tickets: { status: "open" })
    within_list("users") { click_link "Reset" }

    expect(row_ids("users")).to eq(users_by_name)
    expect(query_params("users")).to be_nil
    expect(query_params("tickets")).to eq("status" => "open")
    within_list("users") do
      expect(find_field("Search").value).to be_blank
      expect(page).to have_select("Role", selected: "Any").and have_select("Active", selected: "Any")
      expect(page).to have_select("Per page", selected: "10")
    end
  end

  describe "the other list" do
    def tickets_with(text)
      Ticket.where("title LIKE ?", "%#{text}%")
    end

    def users_with(text)
      User.where("name LIKE :text OR email LIKE :text", text: "%#{text}%")
    end

    users = { "q" => "a", "role" => "agent", "sort" => "email", "direction" => "desc", "page" => "2" }
    tickets = { "tags" => %w[bug billing], "status" => "open", "sort" => "title", "direction" => "asc", "page" => "2" }

    submit = ->(label, value) { -> { select(value, from: label).then { click_button "Apply" } } }
    search = ->(text) { -> { fill_in("Search", with: text).then { click_button "Apply" } } }
    click = ->(text) { -> { click_link text, exact: true } }

    # WHY: narrow enough that every change below shows other rows, wide enough for three pages.
    starting_searches = { "tickets" => "faktura", "users" => "ar" }

    {
      "tickets" => {
        "search" => [search.call("order"), -> { newest_tickets(tickets_with("order")) }],
        "a filter" => [submit.call("Status", "Closed"),
                       -> { newest_tickets(tickets_with("faktura").where(status: "closed")) }],
        "per page" => [submit.call("Per page", "10"), -> { newest_tickets(tickets_with("faktura")).first(10) }],
        "sort" => [click.call("Status"), -> { tickets_with("faktura").order(:status, :id).limit(25).ids }],
        "a page link" => [click.call("3"),
                          -> { tickets_with("faktura").order(created_at: :desc).offset(50).limit(25).ids }],
        "reset" => [click.call("Reset"), -> { newest_tickets }]
      },
      "users" => {
        "search" => [search.call("an"), -> { users_by_name(users_with("an")) }],
        "a filter" => [submit.call("Role", "Admin"), -> { users_by_name(users_with("ar").where(role: "admin")) }],
        "per page" => [submit.call("Per page", "25"), -> { users_with("ar").order(:name).limit(25).ids }],
        "sort" => [click.call("Created"), -> { users_with("ar").order(:created_at).limit(10).ids }],
        "a page link" => [click.call("3"), -> { users_with("ar").order(:name).offset(20).limit(10).ids }],
        "reset" => [click.call("Reset"), -> { users_by_name }]
      }
    }.each do |name, changes|
      other, params = name == "tickets" ? ["users", users] : ["tickets", tickets]

      changes.each do |change, (action, changed_rows)|
        it "is left alone while #{name} shows the right rows after #{change}" do
          visit root_path(other => params, name => { q: starting_searches[name] })
          before = row_ids(other)
          changed_before = row_ids(name)
          within_list(name) { instance_exec(&action) }

          expect(row_ids(name)).to eq(instance_exec(&changed_rows))
          expect(row_ids(name)).not_to be_empty
          expect(row_ids(name)).not_to eq(changed_before)
          expect(query_params(other)).to eq(params)
          expect(before).not_to be_empty
          expect(row_ids(other)).to eq(before)
        end
      end
    end
  end
end
