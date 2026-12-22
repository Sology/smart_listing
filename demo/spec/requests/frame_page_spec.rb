require "rails_helper"

RSpec.describe "The page with the lists in frames", type: :request do
  def html
    response.parsed_body
  end

  it "has both lists with the frame adapter's containers" do
    get "/frame"

    %w[tickets users].each do |name|
      root = html.at_css("[data-smart-listing='#{name}']")
      expect(root["data-smart-listing-adapter"]).to eq("frame")
      expect(root.at_css("turbo-frame##{name}_results")["data-smart-listing-results"]).to eq("")
      expect(root.at_css("form[data-smart-listing-controls]")["data-turbo-frame"]).to eq("#{name}_results")
    end
  end

  it "answers a frame request with that frame only, and keeps its links on the page" do
    get "/frame?tickets[page]=2&users[role]=agent", headers: { "Turbo-Frame" => "tickets_results" }

    expect(html.css("turbo-frame").map { |frame| frame["id"] }).to eq(%w[tickets_results])
    expect(html.css("[data-smart-listing], form")).to be_empty
    links = html.css("turbo-frame a").map { |link| link["href"] }
    expect(links).not_to be_empty
    expect(links).to all(start_with("/frame?"))
  end

  it "rejects what the contract does not have" do
    get "/frame?tickets[foo]=x"

    expect(response).to have_http_status(:bad_request)
  end
end
