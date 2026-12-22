# smart_listing 2.0

Lists in a Rails page that search, filter, sort, paginate and select without application JavaScript. This glossary covers the JavaScript package; the 1.x gem has its own terms.

## Language

**List**:
One searchable, sortable, paginated set of records on a page, identified by its name.
_Avoid_: Table, grid

**Listing**:
The object that represents one bound list to applications and adapters.
_Avoid_: Instance, controller

**Root**:
The element that marks a list and holds everything belonging to it.
_Avoid_: Wrapper, list element

**Results container**:
The part of the root that each load replaces: rows and pagination.
_Avoid_: Frame, content

**Control**:
An element the user operates to change the list state, such as search, a filter or a page link. A row form is not a control.
_Avoid_: Input, widget

**List state**:
The search, filters, sort, page and per-page of a list. Selection is not part of it.
_Avoid_: Params, settings

**URL key**:
The prefix that separates one list's parameters from another's in the URL.
_Avoid_: Namespace, param name

**Base URL**:
The URL a change is applied to: that of the load in flight, or the last one loaded.
_Avoid_: Current URL

**Adapter**:
The part that turns a URL into a request and puts the response on the page. One per kind of Rails response.
_Avoid_: Transport, driver

**Load**:
One replacement of a list's results for a URL, from request to updated page.
_Avoid_: Refresh, fetch

**Reload**:
A load of the state the list already has.
_Avoid_: Refresh
