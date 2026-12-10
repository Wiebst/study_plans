FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
# предпочитать IPv4 при обращении к NuGet (в некоторых сетях IPv6 недоступен)
RUN echo 'precedence ::ffff:0:0/96  100' >> /etc/gai.conf
COPY StudyPlans.Api.csproj ./
RUN dotnet restore
COPY . ./
RUN dotnet publish -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=build /app/publish ./
ENV ASPNETCORE_URLS=http://+:3000
EXPOSE 3000
ENTRYPOINT ["dotnet", "StudyPlans.Api.dll"]
