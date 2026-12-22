class ListContract
  RESERVED = %w[q page per_page sort direction].freeze

  def initialize(definition, params, from_package: false)
    @definition = definition
    @params = params
    @from_package = from_package
  end

  def violations
    return [] if params.nil?
    return ["#{definition.name} is not a set of named parameters"] unless params.is_a?(Hash)

    params.filter_map { |name, value| violation(name, problem(name, value)) } + sort_and_direction_violations
  end

  private

  attr_reader :definition, :params, :from_package

  def violation(name, problem)
    return unless problem

    single_line_name = name.inspect[1...-1]
    "#{definition.name}[#{single_line_name}] #{problem}"
  end

  def problem(name, value)
    return "is not in the contract" unless RESERVED.include?(name) || filters.key?(name)
    unless empty_or_shaped?(name, value)
      return "is not #{filters[name] == :many ? "an array of strings" : "a single string"}"
    end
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

  def sort_and_direction_violations
    given = params.slice("sort", "direction").reject { |_name, value| empty?(value) }
    return [violation(given.keys.first, "comes without #{given.key?("sort") ? "a direction" : "a sort"}")] if given.one?
    return [] unless from_package && given == definition.defaults.slice(:sort, :direction).stringify_keys

    [violation("sort", "and its direction are the default and must be left out")]
  end

  def empty_or_shaped?(name, value)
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
