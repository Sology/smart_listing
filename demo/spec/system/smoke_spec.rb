require "rails_helper"

RSpec.describe "The demo app", type: :system do
  it "renders the page without JavaScript" do
    visit root_path

    expect(page).to have_css("h1", text: "smart_listing demo")
  end

  it "loads Turbo in the browser", :js do
    visit root_path

    expect(page).to have_css("h1", text: "smart_listing demo")
    expect(page.evaluate_script("typeof window.Turbo")).to eq("object")
  end
end
