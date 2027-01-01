using System;
using AuthService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuthService.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// Plan 91, 1.8-216: which token a refresh token was issued in exchange for, so a token
    /// presented again because the answer was lost is told from a stolen one. Empty on older rows:
    /// they keep the strict rule until their session refreshes once.
    /// </summary>
    [DbContext(typeof(AuthDbContext))]
    [Migration("20270101120000_RefreshTokenReplaced")]
    public partial class RefreshTokenReplaced : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "replaced_token_id",
                table: "refresh_tokens",
                type: "uuid",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "replaced_token_id", table: "refresh_tokens");
        }
    }
}
