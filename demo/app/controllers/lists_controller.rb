# Plays the gem's backend: answers as the server contract says (docs/frontend-spec.md, sections 13 and 14).
class ListsController < ApplicationController
  LISTS = { "tickets" => TicketList, "users" => UserList }.freeze

  def index
    @lists = requested_names.map do |name|
      ListQuery.new(LISTS.fetch(name).definition, request.query_parameters[name])
    end

    render :frame if request.headers["Turbo-Frame"]
  end

  private

  # The one list a header asks for, or every list.
  def requested_names
    frame = request.headers["Turbo-Frame"]
    marked = request.headers["X-Smart-Listing"]

    LISTS.keys.select { |name| frame ? frame == "#{name}_results" : [nil, name].include?(marked) }
  end
end
