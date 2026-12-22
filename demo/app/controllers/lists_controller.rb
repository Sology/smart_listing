class ListsController < ApplicationController
  def index
    @tickets = ListQuery.new(TicketList.definition, request.query_parameters["tickets"])
    @users = ListQuery.new(UserList.definition, request.query_parameters["users"])
  end
end
