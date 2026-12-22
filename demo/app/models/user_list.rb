module UserList
  def self.definition
    ListQuery::Definition.new(
      name: "users",
      records: User.all,
      searched: %i[name email],
      filters: { role: :one, active: :one },
      sortable: %w[name email created_at],
      defaults: { sort: "name", direction: "asc", per_page: 10 },
      per_page_choices: [10, 25, 50, 100, 500]
    )
  end
end
