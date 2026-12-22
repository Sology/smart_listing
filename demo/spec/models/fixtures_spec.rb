require "rails_helper"

RSpec.describe "The fixture rows" do
  it "holds 520 tickets and 240 users, with ids from 1" do
    expect(Ticket.order(:id).ids).to eq((1..520).to_a)
    expect(User.order(:id).ids).to eq((1..240).to_a)
  end

  it "uses every value a filter offers" do
    expect(Ticket.distinct.pluck(:status)).to match_array(Ticket::STATUSES)
    expect(Ticket.distinct.pluck(:priority)).to match_array(Ticket::PRIORITIES)
    expect(Ticket.all.flat_map(&:tags).uniq).to match_array(Ticket::TAGS)
    expect(User.distinct.pluck(:role)).to match_array(User::ROLES)
    expect(User.distinct.pluck(:active)).to contain_exactly(true, false)
  end

  it "has a search term that matches only some tickets" do
    matching = Ticket.all.count { |ticket| ticket.title.include?("faktura") }

    expect(matching).to be_between(1, 519)
  end
end
