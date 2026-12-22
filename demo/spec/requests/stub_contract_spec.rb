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
end
