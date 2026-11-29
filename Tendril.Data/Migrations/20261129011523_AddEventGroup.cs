using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Tendril.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddEventGroup : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "EventGroupId",
                table: "Event",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "EventGroup",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EventGroup", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Event_EventGroupId",
                table: "Event",
                column: "EventGroupId");

            migrationBuilder.AddForeignKey(
                name: "FK_Event_EventGroup_EventGroupId",
                table: "Event",
                column: "EventGroupId",
                principalTable: "EventGroup",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Event_EventGroup_EventGroupId",
                table: "Event");

            migrationBuilder.DropTable(
                name: "EventGroup");

            migrationBuilder.DropIndex(
                name: "IX_Event_EventGroupId",
                table: "Event");

            migrationBuilder.DropColumn(
                name: "EventGroupId",
                table: "Event");
        }
    }
}
