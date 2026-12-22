require "rails_helper"

# AC-04: a list inserted into the page later binds without any call from the application.
# The specs only listen for `smart-listing:connect`; they never call the package.
RSpec.describe "AC-04: lists inserted later", :js, type: :system do
  # The names go into an attribute of <html>, which survives a Turbo visit but not a full page load.
  def record_connected_lists
    page.execute_script(<<~JS)
      document.documentElement.dataset.connected = ""
      document.addEventListener("smart-listing:connect", (event) => {
        const { dataset } = document.documentElement
        dataset.connected = `${dataset.connected} ${event.detail.listing.name}`.trim()
      })
    JS
  end

  def have_connected_lists(names)
    have_css("html[data-connected='#{names}']")
  end

  def list_html(name)
    <<~HTML
      <div data-smart-listing="#{name}" data-smart-listing-adapter="none">
        <div id="#{name}_results" data-smart-listing-results>No #{name}</div>
      </div>
    HTML
  end

  before do
    visit root_path
    record_connected_lists
  end

  it "binds a list inserted by a Turbo Stream" do
    page.execute_script("document.body.insertAdjacentHTML('beforeend', `<div id='stream_target'></div>`)")
    page.execute_script("Turbo.renderStreamMessage(arguments[0])", <<~HTML)
      <turbo-stream action="append" target="stream_target">
        <template>#{list_html("comments")}</template>
      </turbo-stream>
    HTML

    expect(page).to have_css("#stream_target [data-smart-listing='comments']")
    expect(page).to have_connected_lists("comments")
  end

  it "binds a list inserted into an open dialog" do
    page.execute_script(<<~JS)
      const dialog = document.createElement("dialog")
      document.body.append(dialog)
      dialog.showModal()
    JS
    expect(page).to have_css("dialog[open]")
    expect(page).to have_connected_lists("")

    page.execute_script("document.querySelector('dialog').innerHTML = arguments[0]", list_html("attachments"))

    expect(page).to have_css("dialog[open] [data-smart-listing='attachments']")
    expect(page).to have_connected_lists("attachments")
  end

  it "binds the lists of the next page after a Turbo visit" do
    page.execute_script(<<~JS)
      document.body.insertAdjacentHTML("afterbegin", `<a href="/?tickets[page]=2">Next page</a>`)
    JS
    click_link "Next page"

    expect(page).to have_css("#tickets_results[data-smart-listing-page='2']")
    expect(page).to have_connected_lists("tickets users")
  end
end
