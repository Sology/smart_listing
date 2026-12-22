require "rails_helper"

# docs/frontend-spec.md, section 13, "Requests".
RSpec.describe ListContract do
  let(:definition) do
    ListQuery::Definition.new(
      name: "fruits",
      records: [],
      searched: %i[title],
      filters: { status: :one, tags: :many },
      sortable: %w[title status],
      defaults: { sort: "title", direction: "asc", per_page: 3 },
      per_page_choices: [1, 2, 3]
    )
  end

  def violations(params)
    described_class.new(definition, params).violations
  end

  def package_violations(params)
    described_class.new(definition, params, from_package: true).violations
  end

  # One violation, about the parameter with this full name.
  def reject(parameter)
    contain_exactly(start_with("#{parameter} "))
  end

  describe "the namespace" do
    it "may be absent or a hash" do
      expect(violations(nil)).to eq([])
      expect(violations({})).to eq([])
    end

    it "is nothing else" do
      expect(violations("x")).to reject("fruits")
      expect(violations("")).to reject("fruits")
      expect(violations(["x"])).to reject("fruits")
    end
  end

  describe "names" do
    it "accepts the reserved parameters and the list's filters" do
      params = { "q" => "a", "page" => "2", "per_page" => "2", "sort" => "status", "direction" => "desc",
                 "status" => "open", "tags" => %w[sweet] }

      expect(violations(params)).to eq([])
      expect(package_violations(params)).to eq([])
    end

    it "rejects any other name" do
      expect(violations("foo" => "x")).to eq(["fruits[foo] is not in the contract"])
      expect(violations("foo" => "")).to reject("fruits[foo]")
      expect(violations("title" => "x")).to reject("fruits[title]")
    end

    it "names every parameter that is wrong" do
      expect(violations("foo" => "x", "q" => "a", "page" => "0"))
        .to contain_exactly(start_with("fruits[foo] "), start_with("fruits[page] "))
    end

    it "keeps a violation on one line, whatever the name" do
      expect(violations("a\nb" => "x")).to eq(['fruits[a\nb] is not in the contract'])
    end
  end

  describe "shapes" do
    it "rejects anything but a single string" do
      %w[q page per_page status].each do |name|
        [["x"], [""], { "a" => "x" }].each do |value|
          expect(violations(name => value)).to reject("fruits[#{name}]"), "#{name} #{value.inspect}"
        end
      end
    end

    it "accepts only an array of strings for a filter with many values" do
      expect(violations("tags" => %w[sweet crisp])).to eq([])
      ["sweet", { "0" => "sweet" }, [{ "a" => "x" }], ["sweet", ["crisp"]]].each do |value|
        expect(violations("tags" => value)).to reject("fruits[tags]"), value.inspect
      end
    end
  end

  describe "values" do
    it "accepts a positive integer as the page" do
      %w[1 2 99].each { |page| expect(violations("page" => page)).to eq([]), page }
      ["0", "-1", "1.5", "2x", "x", " ", "2\n"].each do |page|
        expect(violations("page" => page)).to reject("fruits[page]"), page.inspect
      end
    end

    it "accepts one of the choices per page" do
      expect(violations("per_page" => "2")).to eq([])
      expect(violations("per_page" => "7")).to reject("fruits[per_page]")
    end

    it "accepts a sortable column" do
      expect(violations("sort" => "status", "direction" => "asc")).to eq([])
      expect(violations("sort" => "id", "direction" => "asc")).to reject("fruits[sort]")
    end

    it "accepts asc and desc" do
      expect(violations("sort" => "title", "direction" => "desc")).to eq([])
      expect(violations("sort" => "title", "direction" => "up")).to reject("fruits[direction]")
    end

    it "leaves search and filter values free" do
      expect(violations("q" => ".*", "status" => "lost", "tags" => %w[lost])).to eq([])
    end
  end

  describe "sort and direction" do
    it "come together" do
      expect(violations("sort" => "status")).to reject("fruits[sort]")
      expect(violations("direction" => "desc")).to reject("fruits[direction]")
      expect(package_violations("sort" => "title")).to reject("fruits[sort]")
      expect(violations("sort" => "status", "direction" => "")).to reject("fruits[sort]")
    end
  end

  describe "empty values" do
    empty = { "q" => "", "page" => "", "per_page" => nil, "sort" => "", "direction" => "", "status" => "",
              "tags" => [""] }

    it "count as absent" do
      expect(violations(empty)).to eq([])
      expect(violations("tags" => "")).to eq([])
      expect(violations("tags" => [nil, "sweet"])).to eq([])
    end

    it "are never sent by the package" do
      expect(package_violations(empty)).to match_array(
        empty.keys.map { |name| start_with("fruits[#{name}] ") }
      )
      expect(package_violations("tags" => ["", "sweet"])).to reject("fruits[tags]")
    end
  end

  describe "default values" do
    it "are accepted" do
      expect(violations("page" => "1", "per_page" => "3", "sort" => "title", "direction" => "asc")).to eq([])
    end

    it "are never sent by the package" do
      expect(package_violations("page" => "1")).to reject("fruits[page]")
      expect(package_violations("per_page" => "3")).to reject("fruits[per_page]")
      expect(package_violations("sort" => "title", "direction" => "asc")).to reject("fruits[sort]")
    end

    it "may be half of a sort that is not the default" do
      expect(package_violations("sort" => "title", "direction" => "desc")).to eq([])
      expect(package_violations("sort" => "status", "direction" => "asc")).to eq([])
    end
  end
end
