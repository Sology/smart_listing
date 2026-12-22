class ListsController < ApplicationController
  LISTS = { "tickets" => TicketList, "users" => UserList }.freeze

  def index
    violations = header_violations + parameter_violations
    log_request(violations)
    return render plain: violations.join("\n"), status: :bad_request if violations.any?

    @lists = requested_list_names.map { |name| ListQuery.new(LISTS.fetch(name).definition, raw_list_params(name)) }
    render :frame if frame_header
  end

  private

  # WHY: Rails parses the query string before rescue_from can act
  def process_action(*)
    super
  rescue ActionController::BadRequest => error
    single_line_message = error.message.inspect
    log_request([single_line_message])
    raise
  end

  def frame_header
    request.headers["Turbo-Frame"]
  end

  def package_header
    request.headers["X-Smart-Listing"]
  end

  def raw_list_params(name)
    request.query_parameters[name]
  end

  def framed_list_name
    LISTS.keys.find { |name| frame_header == "#{name}_results" }
  end

  def requested_list_names
    name = framed_list_name || package_header
    LISTS.key?(name) ? [name] : LISTS.keys
  end

  def header_violations
    frame = "Turbo-Frame #{frame_header.inspect}"
    package = "X-Smart-Listing #{package_header.inspect}"
    unknown = []
    unknown << "#{frame} names no list here" if frame_header && !framed_list_name
    unknown << "#{package} names no list here" if package_header && !LISTS.key?(package_header)
    return unknown if unknown.any? || !frame_header || !package_header || framed_list_name == package_header

    ["#{frame} and #{package} name different lists"]
  end

  def parameter_violations
    requested_list_names.flat_map do |name|
      definition = LISTS.fetch(name).definition
      ListContract.new(definition, raw_list_params(name), from_package: package_header == name).violations
    end
  end

  def log_request(violations)
    line = "[stub] #{violations.any? ? "rejected" : "accepted"} #{request.method} #{request.fullpath} " \
           "Turbo-Frame=#{frame_header.inspect} X-Smart-Listing=#{package_header.inspect}"
    line += ": #{violations.join("; ")}" if violations.any?
    Rails.logger.info(line)
  end
end
