class CreateTickets < ActiveRecord::Migration[8.1]
  def change
    create_table :tickets do |t|
      t.string :title, null: false
      t.string :status, null: false
      t.string :priority, null: false
      t.json :tags, null: false

      t.timestamps
    end
  end
end
