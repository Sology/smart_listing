# Plays the gem's backend: answers as the server contract says and refuses a request outside it
# (docs/frontend-spec.md, sections 13 and 14).
class ListsController < ApplicationController
  LISTS = { "tickets" => TicketList, "users" => UserList }.freeze

  def index
    violations = header_violations + parameter_violations
    log_request(violations)
    return render plain: violations.join("\n"), status: :bad_request if violations.any?

    @lists = requested_names.map { |name| ListQuery.new(LISTS.fetch(name).definition, list_params(name)) }
    render :frame if frame_header
  end

  private

  # Rails parses the query string before the action and before `rescue_from` can act, so its error is caught here. The
  # answer stays Rails' own 400. `inspect`, because the message repeats raw text from the request.
  def process_action(*)
    super
  rescue ActionController::BadRequest => error
    log_request([error.message.inspect])
    raise
  end

  def frame_header
    request.headers["Turbo-Frame"]
  end

  # On every request the package makes, and on no other.
  def package_header
    request.headers["X-Smart-Listing"]
  end

  # The raw value under the list's URL key.
  def list_params(name)
    request.query_parameters[name]
  end

  # The list whose results Turbo-Frame asks for, or nil.
  def framed_name
    LISTS.keys.find { |name| frame_header == "#{name}_results" }
  end

  # The list a header names, or every list.
  def requested_names
    name = framed_name || package_header
    LISTS.key?(name) ? [name] : LISTS.keys
  end

  def header_violations
    frame = "Turbo-Frame #{frame_header.inspect}"
    package = "X-Smart-Listing #{package_header.inspect}"
    unknown = []
    unknown << "#{frame} names no list here" if frame_header && !framed_name
    unknown << "#{package} names no list here" if package_header && !LISTS.key?(package_header)
    return unknown if unknown.any? || !frame_header || !package_header || framed_name == package_header

    ["#{frame} and #{package} name different lists"]
  end

  def parameter_violations
    requested_names.flat_map do |name|
      ListContract.new(LISTS.fetch(name).definition, list_params(name), from_package: package_header == name).violations
    end
  end

  # One line per request. The tag is fixed, so the log of a full demo run can be searched for `[stub] rejected` (AC-43).
  def log_request(violations)
    line = "[stub] #{violations.any? ? "rejected" : "accepted"} #{request.method} #{request.fullpath} " \
           "Turbo-Frame=#{frame_header.inspect} X-Smart-Listing=#{package_header.inspect}"
    line += ": #{violations.join("; ")}" if violations.any?
    Rails.logger.info(line)
  end
end
