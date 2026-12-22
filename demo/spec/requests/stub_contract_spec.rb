require "rails_helper"

# The stub's side of the server contract (docs/frontend-spec.md, sections 13 and 14).
RSpec.describe "The stub", type: :request do
  def html
    response.parsed_body
  end

  def rows(name)
    html.css("##{name}_results [data-smart-listing-row]").map { |row| row["data-smart-listing-row"] }
  end

  def roots
    html.css("[data-smart-listing]").map { |root| root["data-smart-listing"] }
  end

  def metadata(name)
    results = html.at_css("##{name}_results")
    %w[results total page pages].map { |fact| results["data-smart-listing-#{fact}"] }
  end

  describe "a frame load" do
    let(:url) { "/?tickets[status]=open&tickets[page]=2&users[role]=agent" }

    it "gets the results of the list as the frame, as the full page shows them" do
      get url
      page = { rows: rows("tickets"), metadata: metadata("tickets"),
               links: html.css("#tickets_results a").map { |link| link["href"] } }

      get url, headers: { "Turbo-Frame" => "tickets_results", "X-Smart-Listing" => "tickets" }

      expect(response).to have_http_status(:ok)
      expect(html.css("turbo-frame").map { |frame| frame["id"] }).to eq(%w[tickets_results])
      expect(page[:rows].size).to eq(25)
      expect(rows("tickets")).to eq(page[:rows])
      expect(metadata("tickets")).to eq(page[:metadata])
      expect(html.css("#tickets_results a").map { |link| link["href"] }).to eq(page[:links])
    end

    it "gets nothing else" do
      get url, headers: { "Turbo-Frame" => "tickets_results" }

      expect(html.at_css("#users_results")).to be_nil
      expect(html.at_css("form")).to be_nil
      expect(html.at_css("h1")).to be_nil
      expect(roots).to eq([])
    end

    it "works for the other list" do
      get url, headers: { "Turbo-Frame" => "users_results" }

      expect(html.css("turbo-frame").map { |frame| frame["id"] }).to eq(%w[users_results])
      expect(rows("users").size).to eq(10)
    end
  end

  describe "a page load" do
    it "gets both lists" do
      get "/"

      expect(roots).to eq(%w[tickets users])
      expect(html.at_css("turbo-frame")).to be_nil
    end

    it "gets only the list that X-Smart-Listing names" do
      get "/?users[role]=agent", headers: { "X-Smart-Listing" => "users" }

      expect(response).to have_http_status(:ok)
      expect(html.at_css("h1")).to be_present
      expect(roots).to eq(%w[users])
      expect(html.at_css("form")).to be_present
      expect(rows("users").size).to eq(10)
    end

    it "queries only the lists it renders" do
      queries = []
      count = ->(event) { queries << event.payload[:sql] }
      ActiveSupport::Notifications.subscribed(count, "sql.active_record") do
        get "/", headers: { "X-Smart-Listing" => "users" }
      end

      expect(queries.grep(/"users"/)).not_to be_empty
      expect(queries.grep(/"tickets"/)).to be_empty
    end
  end

  describe "the defaults on the root" do
    %w[tickets users].each do |name|
      it "are what the server uses for #{name} without parameters" do
        get "/"
        without = rows(name)
        root = html.at_css("[data-smart-listing='#{name}']")
        defaults = URI.decode_www_form(root["data-smart-listing-defaults"]).to_h

        expect(defaults.keys).to eq(%w[sort direction per_page])
        get root_path(name => defaults)

        expect(without).not_to be_empty
        expect(rows(name)).to eq(without)
      end
    end
  end

  describe "AC-44: a parameter outside the contract" do
    it "is rejected and named" do
      get "/?tickets[foo]=x&users[bar]=x"

      expect(response).to have_http_status(:bad_request)
      expect(response.media_type).to eq("text/plain")
      expect(response.body.lines(chomp: true))
        .to eq(["tickets[foo] is not in the contract", "users[bar] is not in the contract"])
    end

    it "is rejected in a frame load" do
      get "/?tickets[foo]=x", headers: { "Turbo-Frame" => "tickets_results" }

      expect(response).to have_http_status(:bad_request)
      expect(response.body).to include("tickets[foo]")
    end

    { "tickets=x" => "tickets", "tickets[]=x" => "tickets", "tickets[q][]=x" => "tickets[q]",
      "tickets[q][a]=x" => "tickets[q]", "tickets[page]=-1" => "tickets[page]", "tickets[page]=x" => "tickets[page]",
      "tickets[tags]=x" => "tickets[tags]", "tickets[tags][a]=x" => "tickets[tags]",
      "tickets[sort]=id" => "tickets[sort]", "tickets[per_page]=0" => "tickets[per_page]" }.each do |query, parameter|
      it "is rejected as #{query}" do
        get "/?#{query}"

        expect(response).to have_http_status(:bad_request)
        expect(response.body).to start_with("#{parameter} ")
      end
    end
  end

  describe "empty and default values" do
    # What a browser sends for the form as it is rendered, with no control changed.
    let(:unfilled_form) do
      get "/"
      form = html.at_css("[data-smart-listing='tickets'] form")
      inputs = form.css("input[name]:not([type=radio]):not([type=checkbox]), input[name][checked]")
      selects = form.css("select").map { |select| [select["name"], select.at_css("option[selected]")["value"]] }
      "/?#{URI.encode_www_form(inputs.map { |input| [input["name"], input["value"].to_s] } + selects)}"
    end

    it "are accepted from the form without JavaScript" do
      expect(unfilled_form).to include("tickets%5Bq%5D=&", "tickets%5Bstatus%5D=&", "tickets%5Bper_page%5D=25")
      get unfilled_form

      expect(response).to have_http_status(:ok)
      expect(rows("tickets").size).to eq(25)
    end

    it "are rejected from the package" do
      get unfilled_form, headers: { "X-Smart-Listing" => "tickets" }

      expect(response).to have_http_status(:bad_request)
      expect(response.body).to include("tickets[q] is empty", "tickets[per_page] is the default")
    end
  end

  describe "what the stub ignores" do
    it "is every other namespace and top-level parameter" do
      get "/?orders[foo]=x&orders[page]=-1&foo=x&page=-1&b[]=1"

      expect(response).to have_http_status(:ok)
    end

    it "is the parameters of a list it does not render" do
      [{ "Turbo-Frame" => "tickets_results" }, { "X-Smart-Listing" => "tickets" }].each do |headers|
        get("/?users[foo]=x&users[page]=-1", headers:)

        expect(response).to have_http_status(:ok)
      end
    end
  end

  describe "a header" do
    {
      "an unknown Turbo-Frame" => { "Turbo-Frame" => "orders_results" },
      "a Turbo-Frame that is a list name" => { "Turbo-Frame" => "tickets" },
      "an unknown X-Smart-Listing" => { "X-Smart-Listing" => "orders" },
      "an unknown X-Smart-Listing with a good Turbo-Frame" =>
        { "Turbo-Frame" => "tickets_results", "X-Smart-Listing" => "orders" },
      "two headers that name different lists" => { "Turbo-Frame" => "tickets_results", "X-Smart-Listing" => "users" }
    }.each do |name, headers|
      it "is rejected: #{name}" do
        get("/", headers:)

        expect(response).to have_http_status(:bad_request)
        expect(response.body.lines.size).to eq(1)
        expect(response.body).to include(headers.values.last.inspect)
      end
    end
  end

  describe "the log" do
    def stub_lines
      log = StringIO.new
      logger = ActiveSupport::Logger.new(log)
      Rails.logger.broadcast_to(logger)
      yield
      log.string.lines(chomp: true).grep(/\A\[stub\]/)
    ensure
      Rails.logger.stop_broadcasting_to(logger)
    end

    it "has one line for an accepted request" do
      lines = stub_lines do
        get "/?tickets[page]=2", headers: { "Turbo-Frame" => "tickets_results", "X-Smart-Listing" => "tickets" }
      end

      expect(lines).to eq(
        ['[stub] accepted GET /?tickets[page]=2 Turbo-Frame="tickets_results" X-Smart-Listing="tickets"']
      )
    end

    it "has one line for a rejected request, with the violations" do
      lines = stub_lines { get "/?tickets[foo]=x&tickets[page]=0", headers: { "X-Smart-Listing" => "tickets" } }

      expect(lines).to eq(
        ['[stub] rejected GET /?tickets[foo]=x&tickets[page]=0 Turbo-Frame=nil X-Smart-Listing="tickets": ' \
         "tickets[foo] is not in the contract; tickets[page] is not a positive integer"]
      )
    end

    ["tickets=x&tickets[a]=1", "tickets[q]=%FF", "tickets%0A=x&tickets%0A[a]=1"].each do |query|
      it "has one line for a query string Rails cannot parse: #{query}" do
        lines = stub_lines do
          get "/?#{query}", headers: { "Turbo-Frame" => "tickets_results", "X-Smart-Listing" => "tickets" }
        end

        expect(response).to have_http_status(:bad_request)
        expect(lines.size).to eq(1)
        expect(lines.first).to start_with(
          "[stub] rejected GET /?#{query} Turbo-Frame=\"tickets_results\" X-Smart-Listing=\"tickets\": " \
          '"Invalid query parameters: '
        ).and end_with('"')
      end
    end

    it "stays on one line, whatever the request holds" do
      lines = stub_lines { get "/?tickets[a%0A[stub]=x", headers: { "X-Smart-Listing" => "a\n[stub] accepted" } }

      expect(lines.size).to eq(1)
      expect(lines.first).to start_with("[stub] rejected ").and include('X-Smart-Listing="a\n[stub] accepted"')
    end
  end
end
