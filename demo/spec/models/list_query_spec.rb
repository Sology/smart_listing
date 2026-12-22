require "rails_helper"

RSpec.describe ListQuery do
  record = Struct.new(:id, :title, :note, :status, :tags, :active, keyword_init: true)

  let(:records) do
    [
      record.new(id: 3, title: "Cherry", note: "red", status: "open", tags: %w[sweet], active: true),
      record.new(id: 1, title: "Apple", note: "green", status: "closed", tags: %w[sweet crisp], active: false),
      record.new(id: 4, title: "Damson", note: "blue", status: "open", tags: [], active: true),
      record.new(id: 2, title: "Banana", note: "Redless", status: "pending", tags: %w[soft], active: true)
    ]
  end

  let(:definition) do
    ListQuery::Definition.new(
      name: "fruits",
      records: records,
      searched: %i[title note],
      filters: { status: :one, active: :one, tags: :many },
      sortable: %w[title status],
      defaults: { sort: "title", direction: "asc", per_page: 3 },
      per_page_choices: [1, 2, 3]
    )
  end

  def query(params = {})
    described_class.new(definition, params)
  end

  def ids(params = {})
    query({ "per_page" => "3" }.merge(params)).rows.map(&:id)
  end

  describe "with no parameters" do
    it "uses the defaults" do
      expect(query).to have_attributes(sort: "title", direction: "asc", per_page: 3, page: 1, q: nil)
      expect(query.filter(:status)).to be_nil
      expect(query.filter(:tags)).to eq([])
      expect(query.defaults).to eq(sort: "title", direction: "asc", per_page: 3)
      expect(query.rows.map(&:id)).to eq([1, 2, 3])
    end

    it "treats a missing namespace the same way" do
      expect(query(nil).rows.map(&:id)).to eq([1, 2, 3])
    end
  end

  describe "search" do
    it "finds a substring in any searched attribute, whatever the case" do
      expect(ids("q" => "RED")).to eq([2, 3])
      expect(query("q" => "RED").q).to eq("RED")
    end

    it "takes the text literally" do
      expect(ids("q" => ".*")).to eq([])
    end
  end

  describe "filters" do
    it "matches a single value" do
      expect(ids("status" => "open")).to eq([3, 4])
      expect(query("status" => "open").filter(:status)).to eq("open")
    end

    it "matches a boolean attribute" do
      expect(ids("active" => "false")).to eq([1])
    end

    it "matches any value of an array filter" do
      expect(ids("tags" => %w[crisp soft])).to eq([1, 2])
      expect(query("tags" => %w[crisp soft]).filter(:tags)).to eq(%w[crisp soft])
    end

    it "combines filters and search" do
      expect(ids("q" => "red", "status" => "open", "tags" => %w[sweet])).to eq([3])
    end

    it "matches nothing for a value no record has" do
      expect(ids("status" => "lost")).to eq([])
    end
  end

  describe "sort" do
    it "sorts both ways" do
      expect(ids("sort" => "title", "direction" => "asc")).to eq([1, 2, 3])
      expect(ids("sort" => "title", "direction" => "desc")).to eq([4, 3, 2])
    end

    it "breaks ties by id, both ways" do
      expect(ids("sort" => "status", "direction" => "asc")).to eq([1, 3, 4])
      expect(ids("sort" => "status", "direction" => "desc")).to eq([2, 3, 4])
    end
  end

  describe "paging" do
    it "cuts the rows into pages" do
      expect(query("page" => "2").rows.map(&:id)).to eq([4])
      expect(query("page" => "2")).to have_attributes(page: 2, pages: 2, total: 4)
      expect(query("per_page" => "1")).to have_attributes(per_page: 1, pages: 4)
    end

    it "counts the rows that match the filters" do
      expect(query("status" => "open", "per_page" => "1")).to have_attributes(total: 2, pages: 2)
    end

    it "has no rows past the last page and keeps the page number" do
      expect(query("page" => "9")).to have_attributes(rows: [], page: 9, pages: 2, total: 4)
      expect(query("page" => "9" * 30).rows).to eq([])
    end

    it "has one page when nothing matches" do
      expect(query("q" => "zzz")).to have_attributes(rows: [], page: 1, pages: 1, total: 0)
    end
  end

  it "gives its whole state by parameter name" do
    expect(query("status" => "open", "tags" => %w[sweet], "page" => "2").state).to eq(
      q: nil, status: "open", active: nil, tags: %w[sweet], sort: "title", direction: "asc", per_page: 3, page: 2
    )
  end

  it "treats blank values as absent" do
    blank = { "q" => " ", "status" => "", "tags" => ["", nil], "sort" => "", "direction" => "", "page" => "",
              "per_page" => "" }

    expect(query(blank)).to have_attributes(q: nil, sort: "title", direction: "asc", page: 1, per_page: 3, total: 4)
    expect(query(blank).filter(:status)).to be_nil
    expect(query(blank).filter(:tags)).to eq([])
  end

  describe "bad values" do
    it "falls back to the default for an unknown sort, direction or per-page" do
      expect(query("sort" => "note", "direction" => "up", "per_page" => "7"))
        .to have_attributes(sort: "title", direction: "asc", per_page: 3)
    end

    it "uses page 1 for a page that is not a positive integer" do
      ["0", "-1", "1.5", "2x", "x", "2\n"].each do |page|
        expect(query("page" => page).page).to eq(1), "page #{page.inspect}"
      end
    end

    it "ignores a value of the wrong shape" do
      [["x"], { "a" => "x" }].each do |value|
        params = %w[q status sort direction page per_page].index_with(value)

        expect(query(params))
          .to have_attributes(q: nil, sort: "title", direction: "asc", page: 1, per_page: 3, total: 4)
        expect(query(params).filter(:status)).to be_nil
      end
      expect(query("tags" => "sweet").filter(:tags)).to eq([])
      expect(query("tags" => { "0" => "sweet" }).filter(:tags)).to eq([])
      expect(query("tags" => [{ "a" => "x" }, "soft"]).filter(:tags)).to eq(%w[soft])
    end

    it "ignores a namespace that is not a hash" do
      expect(query("x").total).to eq(4)
      expect(query(["x"]).total).to eq(4)
    end
  end
end
