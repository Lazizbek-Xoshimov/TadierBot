using Microsoft.AspNetCore.StaticFiles;

namespace TadierBot.WebApi.Extensions;

public static class StaticFileExtensions
{
    /// <summary>
    /// Video va HLS (.m3u8, .ts) fayllarni MIME turlari va CORS headerlari bilan uzatish.
    /// </summary>
    public static IApplicationBuilder UseVideoStaticFiles(this IApplicationBuilder app)
    {
        var provider = new FileExtensionContentTypeProvider();
        provider.Mappings[".m3u8"] = "application/vnd.apple.mpegurl";
        provider.Mappings[".ts"] = "video/mp2t";
        provider.Mappings[".m4v"] = "video/mp4";

        return app.UseStaticFiles(new StaticFileOptions
        {
            ContentTypeProvider = provider,
            OnPrepareResponse = ctx =>
            {
                if (ctx.Context.Request.Path.StartsWithSegments("/videos", StringComparison.OrdinalIgnoreCase))
                {
                    ctx.Context.Response.Headers.AccessControlAllowOrigin = "*";
                    ctx.Context.Response.Headers.AccessControlAllowMethods = "GET, HEAD, OPTIONS";
                    ctx.Context.Response.Headers.AccessControlAllowHeaders = "Range";
                    ctx.Context.Response.Headers.AccessControlExposeHeaders = "Content-Length, Content-Range, Accept-Ranges";
                }
            }
        });
    }
}
