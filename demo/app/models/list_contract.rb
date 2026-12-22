# Says what in one list's parameters is outside the contract (docs/frontend-spec.md, section 13).
#
# `params` is the raw value under the list's URL key, nil when absent. `from_package` is for a request made by the
# package, which never sends empty values and defaults; the form without JavaScript cannot leave them out.
class ListContract
  RESERVED = %w[q page per_page sort direction].freeze

  def initialize(definition, params, from_package: false)
    @definition = definition
    @params = params
    @from_package = from_package
  end

  # Short strings, each starting with the full name of the parameter. None when the request is fine.
  def violations
    return [] if params.nil?
    return ["#{definition.name} is not a set of named parameters"] unless params.is_a?(Hash)

    params.filter_map { |name, value| violation(name, problem(name, value)) } + sort_violations
  end

  private

  attr_reader :definition, :params, :from_package

  # The name comes from the request: `inspect` escapes what could break the line.
  def violation(name, problem)
    "#{definition.name}[#{name.inspect[1...-1]}] #{problem}" if problem
  end

  def problem(name, value)
    return "is not in the contract" unless RESERVED.include?(name) || filters.key?(name)
    return "is not #{filters[name] == :many ? "an array of strings" : "a single string"}" unless shaped?(name, value)
    if empty?(value) || Array(value).any? { |item| empty?(item) }
      return from_package ? "is empty and must be left out" : nil
    end

    value_problem(name, value)
  end

  def value_problem(name, value)
    case name
    when "page" then page_problem(value)
    when "per_page" then per_page_problem(value)
    when "sort" then "is not a sortable column" unless definition.sortable.include?(value)
    when "direction" then "is not asc or desc" unless ListQuery::DIRECTIONS.include?(value)
    end
  end

  def page_problem(value)
    return "is not a positive integer" unless value.match?(/\A[1-9]\d*\z/)

    "is the default and must be left out" if from_package && value == "1"
  end

  def per_page_problem(value)
    return "is not one of the choices" unless definition.per_page_choices.map(&:to_s).include?(value)

    "is the default and must be left out" if from_package && value == definition.defaults[:per_page].to_s
  end

  # What is wrong with the two parameters together (docs/decisions/0021-list-state-and-request-url.md).
  def sort_violations
    given = params.slice("sort", "direction").reject { |_name, value| empty?(value) }
    return [violation(given.keys.first, "comes without #{given.key?("sort") ? "a direction" : "a sort"}")] if given.one?
    return [] unless from_package && given == definition.defaults.slice(:sort, :direction).stringify_keys

    [violation("sort", "and its direction are the default and must be left out")]
  end

  # An empty string has the right shape for every parameter: it counts as absent.
  def shaped?(name, value)
    return true if empty?(value)
    return value.is_a?(String) unless filters[name] == :many

    value.is_a?(Array) && value.all? { |item| item.nil? || item.is_a?(String) }
  end

  def empty?(value)
    value.nil? || value == ""
  end

  def filters
    @filters ||= definition.filters.stringify_keys
  end
end
