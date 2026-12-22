# Turns one list's parameters into its rows and the facts about them. Plain Ruby on the loaded records: it plays the
# gem's backend, which does not exist yet (docs/frontend-spec.md, section 14).
#
# `params` is the hash under the list's URL key, with string keys. A value it cannot use counts as absent.
class ListQuery
  # `filters` maps an attribute to `:one` (a single value) or `:many` (an array, matching any of its values).
  Definition = Data.define(:name, :records, :searched, :filters, :sortable, :defaults, :per_page_choices)

  DIRECTIONS = %w[asc desc].freeze

  delegate :name, :defaults, :per_page_choices, to: :definition

  def initialize(definition, params)
    @definition = definition
    @params = params.is_a?(Hash) ? params : {}
  end

  def rows
    @rows ||= page > pages ? [] : sorted.slice((page - 1) * per_page, per_page)
  end

  def total
    matching.size
  end

  def pages
    [total.fdiv(per_page).ceil, 1].max
  end

  def page
    number = string("page")
    number&.match?(/\A\d+\z/) ? [number.to_i, 1].max : 1
  end

  def per_page
    per_page_choices.find { |choice| choice.to_s == string("per_page") } || defaults[:per_page]
  end

  def sort
    known("sort", definition.sortable) || defaults[:sort]
  end

  def direction
    known("direction", DIRECTIONS) || defaults[:direction]
  end

  def q
    string("q")
  end

  # The value of a `:one` filter or nil; the values of a `:many` filter, none being an empty array.
  def filter(name)
    definition.filters.fetch(name) == :many ? strings(name.to_s) : string(name.to_s)
  end

  # The list state (docs/frontend-spec.md, section 4) by parameter name, defaults included.
  def state
    { q:, **definition.filters.keys.index_with { |name| filter(name) }, sort:, direction:, per_page:, page: }
  end

  private

  attr_reader :definition

  def matching
    @matching ||= definition.records.select { |record| found?(record) && filtered?(record) }
  end

  def found?(record)
    return true unless q

    definition.searched.any? { |attribute| record.public_send(attribute).downcase.include?(q.downcase) }
  end

  def filtered?(record)
    definition.filters.keys.all? do |name|
      wanted = Array(filter(name))
      wanted.empty? || Array(record.public_send(name)).map(&:to_s).intersect?(wanted)
    end
  end

  def sorted
    matching.sort do |a, b|
      order = a.public_send(sort) <=> b.public_send(sort)
      order = -order if direction == "desc"
      order.zero? ? a.id <=> b.id : order
    end
  end

  def known(key, values)
    value = string(key)
    value if values.include?(value)
  end

  def string(key)
    present_string(@params[key])
  end

  def strings(key)
    value = @params[key]
    value.is_a?(Array) ? value.filter_map { |item| present_string(item) } : []
  end

  def present_string(value)
    value if value.is_a?(String) && value.present?
  end
end
