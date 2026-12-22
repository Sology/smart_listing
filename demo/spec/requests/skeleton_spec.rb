require "rails_helper"

# The HTML of docs/frontend-spec.md, sections 3, 6 and 13.
RSpec.describe "The list skeleton", type: :request do
  def html
    response.parsed_body
  end

  def root(name)
    html.at_css("[data-smart-listing='#{name}']")
  end

  # The URL parameters of a link, as pairs.
  def link_params(link)
    URI.decode_www_form(URI(link["href"]).query.to_s)
  end

  {
    "tickets" => {
      defaults: "sort=created_at&direction=desc&per_page=25",
      controls: {
        "search" => %w[tickets[q]],
        "filter" => %w[tickets[status] tickets[priority] tickets[tags][]],
        "per-page" => %w[tickets[per_page]]
      },
      sorts: %w[title status created_at],
      metadata: %w[520 1 21],
      row: "ticket"
    },
    "users" => {
      defaults: "sort=name&direction=asc&per_page=10",
      controls: {
        "search" => %w[users[q]],
        "filter" => %w[users[role] users[active]],
        "per-page" => %w[users[per_page]]
      },
      sorts: %w[name email created_at],
      metadata: %w[240 1 24],
      row: "user"
    }
  }.each do |name, expected|
    describe "of #{name}" do
      before { get root_path }

      let(:results) { root(name).at_css("[data-smart-listing-results]") }

      it "has the root attributes" do
        expect(root(name).name).to eq("div")
        expect(root(name)["data-smart-listing-adapter"]).to eq("none")
        expect(root(name)["data-smart-listing-url-key"]).to eq(name)
        expect(root(name)["data-smart-listing-defaults"]).to eq(expected[:defaults])
      end

      it "names each form control after its URL parameter, outside the results" do
        form = root(name).at_css("form[data-smart-listing-controls]")

        expect(form["method"]).to eq("get")
        expect(results.css("form, input, select")).to be_empty
        expected[:controls].each do |kind, names|
          controls = form.css("[data-smart-listing-control='#{kind}']")
          expect(controls.map { |control| control["name"] }.uniq).to eq(names)
        end
        expect(form.css("a[data-smart-listing-control='reset']").size).to eq(1)
      end

      it "has a label for every form control" do
        root(name).css("input:not([type=hidden]):not([type=submit]), select").each do |control|
          expect(root(name).css("label[for='#{control["id"]}']").size).to eq(1), control.to_s
        end
      end

      it "has the results with their metadata" do
        expect(results["id"]).to eq("#{name}_results")
        expect(%w[total page pages].map { |fact| results["data-smart-listing-#{fact}"] }).to eq(expected[:metadata])
      end

      it "has sort links in the table head and page links in the pagination" do
        sorts = results.css("thead th a[data-smart-listing-control='sort']")
        pages = results.css("nav[data-smart-listing-pagination][aria-label] a[data-smart-listing-control='page']")

        expect(sorts.map { |link| link["data-smart-listing-sort"] }).to eq(expected[:sorts])
        expect(pages.map(&:text)).to eq(["1", "2", "3", expected[:metadata].last])
        expect(results.css("th[aria-sort]").size).to eq(1)
      end

      it "gives each row its DOM id and record id" do
        rows = results.css("tbody tr")

        expect(rows).not_to be_empty
        rows.each { |row| expect(row["id"]).to eq("#{expected[:row]}_#{row["data-smart-listing-row"]}") }
      end

      it "puts no default value in a link" do
        default_sort = URI.decode_www_form(expected[:defaults]).first(2).map(&:last)

        root(name).css("a").each do |link|
          params = link_params(link).to_h

          expect(params.keys).not_to include("#{name}[per_page]")
          expect(params["#{name}[page]"]).not_to eq("1")
          expect(params.values_at("#{name}[sort]", "#{name}[direction]")).not_to eq(default_sort)
          expect(params.values).to all(be_present)
        end
      end
    end
  end

  it "sends the parameters outside the list as they came, and adds no control for them" do
    get "/?b[]=2&b[]=1&a&users[role]=agent&tickets[q]=order"

    kept = [["b[]", "2"], ["b[]", "1"], ["a", ""], ["users[role]", "agent"]]
    hidden = root("tickets").css("input[type=hidden]")
    expect(hidden.map { |input| [input["name"], input["value"].to_s] }).to eq(kept)
    expect(hidden.css("[data-smart-listing-control]")).to be_empty
    expect(link_params(root("tickets").at_css("a[data-smart-listing-control='reset']"))).to eq(kept)
  end

  it "answers a page past the last with its number and the real page count" do
    get root_path(tickets: { page: 99 })

    results = root("tickets").at_css("[data-smart-listing-results]")
    expect(response).to have_http_status(:ok)
    expect(results["data-smart-listing-page"]).to eq("99")
    expect(results["data-smart-listing-pages"]).to eq("21")
    expect(results.css("[data-smart-listing-row]")).to be_empty
  end

  ["tickets=x", "tickets[]=x", "tickets[q][]=x", "tickets[q][a]=x", "tickets[page]=-1", "tickets[page]=x",
   "tickets[tags]=x", "tickets[tags][a]=x", "tickets[sort]=id", "tickets[per_page]=0"].each do |query|
    it "answers #{query} with the default list" do
      get "/?#{query}"

      expect(response).to have_http_status(:ok)
      expect(root("tickets").css("[data-smart-listing-row]").size).to eq(25)
      expect(root("tickets").at_css("a[data-smart-listing-control='reset']")["href"]).to eq("/")
    end
  end

  it "escapes markup in a parameter" do
    markup = %("><script>alert(1)</script>)
    get root_path(tickets: { q: markup }, other: markup, markup => "x")

    expect(response.body).not_to include("<script>alert(1)")
    expect(html.at_css("input[name='tickets[q]']")["value"]).to eq(markup)
    expect(root("tickets").at_css("input[name=other]")["value"]).to eq(markup)
  end
end
