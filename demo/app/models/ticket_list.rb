module TicketList
  def self.definition
    ListQuery::Definition.new(
      name: "tickets",
      records: Ticket.all,
      searched: %i[title],
      filters: { status: :one, priority: :one, tags: :many },
      sortable: %w[title status created_at],
      defaults: { sort: "created_at", direction: "desc", per_page: 25 },
      per_page_choices: [10, 25, 50, 100, 500]
    )
  end
end
