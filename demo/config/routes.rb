Rails.application.routes.draw do
  root "lists#index"
  get "frame", to: "frame_lists#index"
end
