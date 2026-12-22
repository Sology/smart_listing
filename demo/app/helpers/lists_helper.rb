# What the views need besides the list itself: its texts, and URLs and form fields that change one list and leave the
# rest of the query string alone (docs/frontend-spec.md, sections 4 and 13).
module ListsHelper
  # By list name. `columns` maps a heading to its sort column, or nil.
  TEXTS = {
    "tickets" => {
      title: "Tickets",
      columns: { "Title" => "title", "Status" => "status", "Priority" => nil, "Tags" => nil, "Created" => "created_at" }
    },
    "users" => {
      title: "Users",
      columns: { "Name" => "name", "Email" => "email", "Role" => nil, "Active" => nil, "Created" => "created_at" }
    }
  }.freeze

  # The list's title and columns, as locals for its partials.
  def list_texts(list)
    TEXTS.fetch(list.name)
  end

  # The current URL with `changes` made to the list's state.
  def list_url(list, changes)
    url_with(outside_params(list) + list_params(list, list.state.merge(changes)))
  end

  # The current URL without the list's parameters.
  def reset_url(list)
    url_with(outside_params(list))
  end

  # A click on the sorted column turns the direction round; another column starts ascending. The page stays.
  def sort_url(list, column)
    ascending = list.sort == column && list.direction == "asc"
    list_url(list, sort: column, direction: ascending ? "desc" : "asc")
  end

  # What the list's form has to send besides its controls, as hidden inputs.
  def hidden_params(list)
    pairs = outside_params(list) + list_params(list, list.state.slice(:sort, :direction))
    safe_join(pairs.map { |name, value| hidden_field_tag(name, value, id: nil) })
  end

  # The page numbers to link: the first, the last and those around the current one, with nil for a gap.
  def page_numbers(list)
    around = [list.page, list.pages].min
    numbers = [1, *(around - 2..around + 2), list.pages].uniq.select { |number| number.between?(1, list.pages) }

    numbers.sort.slice_when { |a, b| b > a + 1 }.reduce { |shown, run| [*shown, nil, *run] }
  end

  private

  def url_with(pairs)
    pairs.empty? ? request.path : "#{request.path}?#{URI.encode_www_form(pairs)}"
  end

  # The query string's other parameters, as name and value pairs, in their order.
  def outside_params(list)
    URI.decode_www_form(request.query_string).reject do |name, _value|
      name.empty? || name == list.name || name.start_with?("#{list.name}[")
    end
  end

  # The list's state as name and value pairs, without blanks and defaults.
  def list_params(list, state)
    without_defaults(list, state).flat_map do |key, value|
      name = "#{list.name}[#{key}]"
      value.is_a?(Array) ? value.map { |item| ["#{name}[]", item] } : [[name, value]]
    end
  end

  def without_defaults(list, state)
    kept = state.compact_blank
    kept = kept.except(:page) if kept[:page] == 1
    kept = kept.except(:per_page) if kept[:per_page] == list.defaults[:per_page]
    default_sort = list.defaults.slice(:sort, :direction)
    kept.slice(:sort, :direction) == default_sort ? kept.except(:sort, :direction) : kept
  end
end
